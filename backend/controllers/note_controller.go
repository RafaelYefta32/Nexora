package controllers

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"example.com/pkm-app/requests"
	"github.com/gin-gonic/gin"
	"google.golang.org/api/iterator"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

var (
	codeBlockRegex     = regexp.MustCompile("(?s)```.*?```")
	markdownPunctRegex = regexp.MustCompile("[#>*`_|-]")
	whitespaceRegex    = regexp.MustCompile(`\s+`)
)

func normalizeNote(note *models.Note, docID string) {
	note.ID = docID
	if note.TagIDs == nil {
		note.TagIDs = []string{}
	}
	if note.NoteRelations == nil {
		note.NoteRelations = []models.NoteRelation{}
	}
}

func isJSONNull(raw map[string]json.RawMessage, key string) bool {
	val, exists := raw[key]
	return exists && strings.TrimSpace(string(val)) == "null"
}

func summarizeContent(content string) string {
	plain := codeBlockRegex.ReplaceAllString(content, " ")
	plain = markdownPunctRegex.ReplaceAllString(plain, " ")
	plain = whitespaceRegex.ReplaceAllString(plain, " ")
	plain = strings.TrimSpace(plain)

	runes := []rune(plain)
	if len(runes) > 180 {
		return string(runes[:180])
	}
	return plain
}

func estimateReadingMinutes(content string) int {
	words := len(strings.Fields(content))
	minutes := (words + 45) / 90
	if minutes < 1 {
		return 1
	}
	return minutes
}

func parseQueryList(c *gin.Context, key string) []string {
	rawValues := c.QueryArray(key)
	seen := make(map[string]bool)
	result := []string{}

	for _, raw := range rawValues {
		for _, part := range strings.Split(raw, ",") {
			trimmed := strings.TrimSpace(part)
			if trimmed == "" || seen[trimmed] {
				continue
			}
			seen[trimmed] = true
			result = append(result, trimmed)
		}
	}

	return result
}

func noteHasAllTags(noteTagIDs []string, required []string) bool {
	if len(required) == 0 {
		return true
	}
	tagSet := make(map[string]bool, len(noteTagIDs))
	for _, id := range noteTagIDs {
		tagSet[id] = true
	}
	for _, req := range required {
		if !tagSet[req] {
			return false
		}
	}
	return true
}

func noteMatchesSearch(note models.Note, term string, tagNames map[string]string) bool {
	if term == "" {
		return true
	}
	if strings.Contains(strings.ToLower(note.Title), term) {
		return true
	}
	if note.Summary != nil && strings.Contains(strings.ToLower(*note.Summary), term) {
		return true
	}
	if strings.Contains(strings.ToLower(note.Content), term) {
		return true
	}
	for _, tagID := range note.TagIDs {
		if name, ok := tagNames[tagID]; ok && strings.Contains(name, term) {
			return true
		}
	}
	return false
}

func loadUserTagNames(ctx context.Context, userID string) (map[string]string, error) {
	iter := config.Firestore.Collection(models.TagsCollection).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	tagNames := make(map[string]string)
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return nil, err
		}

		var tag models.Tag
		if err := doc.DataTo(&tag); err != nil {
			return nil, err
		}
		tagNames[doc.Ref.ID] = strings.ToLower(tag.Name)
	}
	return tagNames, nil
}

func validateFolderExists(ctx context.Context, userID string, folderID string) (int, string) {
	if strings.TrimSpace(folderID) == "" {
		return http.StatusBadRequest, "folder_id tidak boleh kosong"
	}

	doc, err := config.Firestore.Collection(models.FoldersCollection).Doc(folderID).Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			return http.StatusNotFound, "Folder tidak ditemukan"
		}
		return http.StatusInternalServerError, err.Error()
	}

	var folder models.Folder
	if err := doc.DataTo(&folder); err != nil {
		return http.StatusInternalServerError, err.Error()
	}
	if folder.UserID != userID {
		return http.StatusForbidden, "Folder bukan milik user ini"
	}

	return 0, ""
}

func validateAndNormalizeTagIDs(ctx context.Context, userID string, rawTagIDs []string) ([]string, int, string) {
	if rawTagIDs == nil {
		return []string{}, 0, ""
	}

	seen := make(map[string]bool)
	result := make([]string, 0, len(rawTagIDs))

	for _, tagID := range rawTagIDs {
		if strings.TrimSpace(tagID) == "" {
			return nil, http.StatusBadRequest, "ID tag wajib diisi"
		}
		if seen[tagID] {
			continue
		}

		doc, err := config.Firestore.Collection(models.TagsCollection).Doc(tagID).Get(ctx)
		if err != nil {
			if status.Code(err) == codes.NotFound {
				return nil, http.StatusNotFound, "Tag tidak ditemukan"
			}
			return nil, http.StatusInternalServerError, err.Error()
		}

		var tag models.Tag
		if err := doc.DataTo(&tag); err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		if tag.UserID != userID {
			return nil, http.StatusForbidden, "Tag bukan milik user ini"
		}

		seen[tagID] = true
		result = append(result, tagID)
	}

	return result, 0, ""
}

func validateAndNormalizeRelations(ctx context.Context, userID string, selfNoteID string, rawRelations []models.NoteRelation) ([]models.NoteRelation, int, string) {
	if rawRelations == nil {
		return []models.NoteRelation{}, 0, ""
	}

	seen := make(map[string]bool)
	result := make([]models.NoteRelation, 0, len(rawRelations))

	for _, rel := range rawRelations {
		if strings.TrimSpace(rel.ID) == "" {
			return nil, http.StatusBadRequest, "ID note relasi wajib diisi"
		}
		if selfNoteID != "" && rel.ID == selfNoteID {
			return nil, http.StatusUnprocessableEntity, "Note tidak dapat berelasi dengan dirinya sendiri"
		}
		if !models.ValidRelationTypes[rel.Type] {
			return nil, http.StatusBadRequest, "Tipe relasi note tidak valid"
		}
		if seen[rel.ID] {
			continue
		}

		doc, err := config.Firestore.Collection(models.NotesCollection).Doc(rel.ID).Get(ctx)
		if err != nil {
			if status.Code(err) == codes.NotFound {
				return nil, http.StatusNotFound, "Note relasi tidak ditemukan"
			}
			return nil, http.StatusInternalServerError, err.Error()
		}

		var target models.Note
		if err := doc.DataTo(&target); err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		if target.UserID != userID {
			return nil, http.StatusForbidden, "Note relasi bukan milik user ini"
		}
		if target.Deleted {
			return nil, http.StatusBadRequest, "Note relasi berada di trash"
		}

		seen[rel.ID] = true
		result = append(result, rel)
	}

	return result, 0, ""
}

func cleanupRelationOps(ctx context.Context, userID string, deletedIDs map[string]bool) ([]batchOp, error) {
	if len(deletedIDs) == 0 {
		return nil, nil
	}

	iter := config.Firestore.Collection(models.NotesCollection).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	now := time.Now().UTC()
	var ops []batchOp

	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return nil, err
		}
		if deletedIDs[doc.Ref.ID] {
			continue
		}

		var note models.Note
		if err := doc.DataTo(&note); err != nil {
			return nil, err
		}

		if len(note.NoteRelations) == 0 {
			continue
		}

		filtered := make([]models.NoteRelation, 0, len(note.NoteRelations))
		changed := false
		for _, rel := range note.NoteRelations {
			if deletedIDs[rel.ID] {
				changed = true
				continue
			}
			filtered = append(filtered, rel)
		}

		if changed {
			ops = append(ops, batchOp{
				ref: doc.Ref,
				updates: []firestore.Update{
					{Path: "note_relations", Value: filtered},
					{Path: "updated_at", Value: now},
				},
			})
		}
	}

	return ops, nil
}

// GetNotes mengambil semua note yang belum dihapus untuk user yang sedang login dengan dukungan filter dan sorting.
func GetNotes(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	filterFolder := strings.TrimSpace(c.Query("folder"))
	filterTags := parseQueryList(c, "tag")
	favoritesOnly := c.Query("favorites_only") == "true" || c.Query("favorites") == "true"
	searchTerm := strings.ToLower(strings.TrimSpace(c.Query("search")))
	sortParam := strings.TrimSpace(c.Query("sort"))

	ctx := c.Request.Context()

	var folderSet map[string]bool
	if filterFolder != "" && filterFolder != "all" {
		var folderIDs []string
		visited := make(map[string]bool)
		if err := collectDescendantFolderIDs(ctx, userID, filterFolder, visited, &folderIDs); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		folderSet = make(map[string]bool, len(folderIDs))
		for _, id := range folderIDs {
			folderSet[id] = true
		}
	}

	var tagNames map[string]string
	if searchTerm != "" {
		var err error
		tagNames, err = loadUserTagNames(ctx, userID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	iter := config.Firestore.Collection(models.NotesCollection).
		Where("deleted", "==", false).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	notes := []models.Note{}
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		var note models.Note
		if err := doc.DataTo(&note); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		normalizeNote(&note, doc.Ref.ID)

		if favoritesOnly && !note.Favorite {
			continue
		}
		if folderSet != nil && (note.FolderID == nil || !folderSet[*note.FolderID]) {
			continue
		}
		if !noteHasAllTags(note.TagIDs, filterTags) {
			continue
		}
		if !noteMatchesSearch(note, searchTerm, tagNames) {
			continue
		}

		notes = append(notes, note)
	}

	sort.Slice(notes, func(i, j int) bool {
		switch sortParam {
		case "title", "title_asc":
			return strings.ToLower(notes[i].Title) < strings.ToLower(notes[j].Title)
		case "created":
			return notes[i].CreatedAt.After(notes[j].CreatedAt)
		case "reading", "reading_time":
			return notes[i].ReadingMinutes > notes[j].ReadingMinutes
		case "updated", "recently_updated":
			return notes[i].UpdatedAt.After(notes[j].UpdatedAt)
		default:
			return notes[i].UpdatedAt.After(notes[j].UpdatedAt)
		}
	})

	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

// GetNotebyId mengambil detail satu note berdasarkan ID dokumen Firestore.
func GetNotebyId(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	doc, err := config.Firestore.Collection(models.NotesCollection).Doc(paramsId).Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := doc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if note.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	normalizeNote(&note, doc.Ref.ID)

	c.JSON(http.StatusOK, gin.H{
		"note": note,
	})
}

// GetDeletedNotes mengambil semua note yang berada di trash untuk user yang sedang login.
func GetDeletedNotes(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	searchTerm := strings.ToLower(strings.TrimSpace(c.Query("search")))
	ctx := c.Request.Context()

	var tagNames map[string]string
	if searchTerm != "" {
		var err error
		tagNames, err = loadUserTagNames(ctx, userID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	iter := config.Firestore.Collection(models.NotesCollection).
		Where("deleted", "==", true).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	notes := []models.Note{}
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		var note models.Note
		if err := doc.DataTo(&note); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		normalizeNote(&note, doc.Ref.ID)

		if !noteMatchesSearch(note, searchTerm, tagNames) {
			continue
		}

		notes = append(notes, note)
	}

	sort.Slice(notes, func(i, j int) bool {
		ti := notes[i].UpdatedAt
		if notes[i].DeletedAt != nil {
			ti = *notes[i].DeletedAt
		}
		tj := notes[j].UpdatedAt
		if notes[j].DeletedAt != nil {
			tj = *notes[j].DeletedAt
		}
		return ti.After(tj)
	})

	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

// CreateNote membuat note baru dengan tag_ids dan note_relations tersimpan langsung di dokumen Note.
func CreateNote(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	var request requests.CreateNoteRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	title := strings.TrimSpace(request.Title)
	if title == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "title tidak boleh kosong",
		})
		return
	}

	if request.Progress < 0 || request.Progress > 100 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "progress harus berada di antara 0 sampai 100",
		})
		return
	}

	ctx := c.Request.Context()

	if request.FolderID != nil {
		if code, msg := validateFolderExists(ctx, userID, *request.FolderID); code != 0 {
			c.JSON(code, gin.H{"error": msg})
			return
		}
	}

	tagIDs, code, msg := validateAndNormalizeTagIDs(ctx, userID, request.TagIDs)
	if code != 0 {
		c.JSON(code, gin.H{"error": msg})
		return
	}

	noteRelations, code, msg := validateAndNormalizeRelations(ctx, userID, "", request.NoteRelations)
	if code != 0 {
		c.JSON(code, gin.H{"error": msg})
		return
	}

	summary := request.Summary
	if summary == nil {
		autoSummary := summarizeContent(request.Content)
		summary = &autoSummary
	}

	readingMinutes := request.ReadingMinutes
	if readingMinutes <= 0 {
		readingMinutes = estimateReadingMinutes(request.Content)
	}

	now := time.Now().UTC()
	docRef := config.Firestore.Collection(models.NotesCollection).NewDoc()

	note := models.Note{
		ID:             docRef.ID,
		UserID:         userID,
		FolderID:       request.FolderID,
		TagIDs:         tagIDs,
		NoteRelations:  noteRelations,
		Title:          title,
		Content:        request.Content,
		Summary:        summary,
		Favorite:       request.Favorite,
		Deleted:        false,
		DeletedAt:      nil,
		ReadingMinutes: readingMinutes,
		Progress:       request.Progress,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	if _, err := docRef.Set(ctx, note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	recordActivity(ctx, userID, "created", note.ID, note.Title)

	c.JSON(http.StatusCreated, gin.H{
		"message": "Note berhasil dibuat",
		"note":    note,
	})
}

// UpdateNote memperbarui field note yang dikirim dalam payload (termasuk tag_ids dan note_relations).
func UpdateNote(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var existingNote models.Note
	if err := doc.DataTo(&existingNote); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if existingNote.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	normalizeNote(&existingNote, doc.Ref.ID)

	body, err := c.GetRawData()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var request requests.UpdateNoteRequest
	if err := json.Unmarshal(body, &request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var raw map[string]json.RawMessage
	if err := json.Unmarshal(body, &raw); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updates := []firestore.Update{}

	if _, exists := raw["title"]; exists {
		if isJSONNull(raw, "title") || request.Title == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "title tidak boleh null"})
			return
		}
		title := strings.TrimSpace(*request.Title)
		if title == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "title tidak boleh kosong"})
			return
		}
		updates = append(updates, firestore.Update{Path: "title", Value: title})
	}

	contentChanged := false
	newContent := existingNote.Content
	if _, exists := raw["content"]; exists {
		if isJSONNull(raw, "content") || request.Content == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "content tidak boleh null"})
			return
		}
		newContent = *request.Content
		contentChanged = true
		updates = append(updates, firestore.Update{Path: "content", Value: newContent})
	}

	if _, exists := raw["summary"]; exists {
		updates = append(updates, firestore.Update{Path: "summary", Value: request.Summary})
	} else if contentChanged {
		autoSummary := summarizeContent(newContent)
		updates = append(updates, firestore.Update{Path: "summary", Value: &autoSummary})
	}

	if _, exists := raw["folder_id"]; exists {
		if request.FolderID != nil {
			if code, msg := validateFolderExists(ctx, existingNote.UserID, *request.FolderID); code != 0 {
				c.JSON(code, gin.H{"error": msg})
				return
			}
		}
		updates = append(updates, firestore.Update{Path: "folder_id", Value: request.FolderID})
	}

	if _, exists := raw["favorite"]; exists {
		if isJSONNull(raw, "favorite") || request.Favorite == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "favorite tidak boleh null"})
			return
		}
		updates = append(updates, firestore.Update{Path: "favorite", Value: *request.Favorite})
	}

	if _, exists := raw["reading_minutes"]; exists {
		if isJSONNull(raw, "reading_minutes") || request.ReadingMinutes == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "reading_minutes tidak boleh null"})
			return
		}
		if *request.ReadingMinutes < 1 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "reading_minutes minimal 1"})
			return
		}
		updates = append(updates, firestore.Update{Path: "reading_minutes", Value: *request.ReadingMinutes})
	} else if contentChanged {
		updates = append(updates, firestore.Update{Path: "reading_minutes", Value: estimateReadingMinutes(newContent)})
	}

	if _, exists := raw["progress"]; exists {
		if isJSONNull(raw, "progress") || request.Progress == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "progress tidak boleh null"})
			return
		}
		if *request.Progress < 0 || *request.Progress > 100 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "progress harus berada di antara 0 sampai 100"})
			return
		}
		updates = append(updates, firestore.Update{Path: "progress", Value: *request.Progress})
	}

	if _, exists := raw["tag_ids"]; exists {
		tagIDs, code, msg := validateAndNormalizeTagIDs(ctx, existingNote.UserID, request.TagIDs)
		if code != 0 {
			c.JSON(code, gin.H{"error": msg})
			return
		}
		updates = append(updates, firestore.Update{Path: "tag_ids", Value: tagIDs})
	}

	if _, exists := raw["note_relations"]; exists {
		noteRelations, code, msg := validateAndNormalizeRelations(ctx, existingNote.UserID, paramsId, request.NoteRelations)
		if code != 0 {
			c.JSON(code, gin.H{"error": msg})
			return
		}
		updates = append(updates, firestore.Update{Path: "note_relations", Value: noteRelations})
	}

	updates = append(updates, firestore.Update{
		Path:  "updated_at",
		Value: time.Now().UTC(),
	})

	if _, err := docRef.Update(ctx, updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	updatedDoc, err := docRef.Get(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := updatedDoc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	normalizeNote(&note, updatedDoc.Ref.ID)

	recordActivity(ctx, userID, "updated", note.ID, note.Title)

	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil diupdate",
		"note":    note,
	})
}

// FavNote mengubah status favorite note (toggle favorite / unfavorite).
func FavNote(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := doc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if note.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	normalizeNote(&note, doc.Ref.ID)

	newFav := !note.Favorite
	now := time.Now().UTC()

	if _, err := docRef.Update(ctx, []firestore.Update{
		{Path: "favorite", Value: newFav},
		{Path: "updated_at", Value: now},
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	note.Favorite = newFav
	note.UpdatedAt = now

	message := "Note berhasil dimasukkan ke favorite"
	if newFav {
		recordActivity(ctx, userID, "favorited", note.ID, note.Title)
	} else {
		message = "Note berhasil dihapus dari favorite"
	}

	c.JSON(http.StatusOK, gin.H{
		"message": message,
		"note":    note,
	})
}

// TrashNote memindahkan note ke trash atau mengembalikannya (restore).
// Mendukung body opsional { "deleted": true/false } agar idempotent, atau toggle jika body kosong.
func TrashNote(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := doc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if note.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	normalizeNote(&note, doc.Ref.ID)

	var req requests.TrashNoteRequest
	if err := c.ShouldBindJSON(&req); err != nil && err != io.EOF {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	newDeleted := !note.Deleted
	if req.Deleted != nil {
		newDeleted = *req.Deleted
	}

	now := time.Now().UTC()
	var (
		newDeletedAt *time.Time
		message      string
		activityKind string
	)

	if newDeleted {
		newDeletedAt = &now
		message = "Note berhasil dipindahkan ke trash"
		activityKind = "deleted"
	} else {
		newDeletedAt = nil
		message = "Note berhasil dikembalikan dari trash"
		activityKind = "restored"
	}

	changed := newDeleted != note.Deleted
	if changed {
		if _, err := docRef.Update(ctx, []firestore.Update{
			{Path: "deleted", Value: newDeleted},
			{Path: "deleted_at", Value: newDeletedAt},
			{Path: "updated_at", Value: now},
		}); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		note.Deleted = newDeleted
		note.DeletedAt = newDeletedAt
		note.UpdatedAt = now
		recordActivity(ctx, userID, activityKind, note.ID, note.Title)
	}

	c.JSON(http.StatusOK, gin.H{
		"message": message,
		"note":    note,
	})
}

// AddNoteRelation menambahkan relasi dari satu note ke note lain.
func AddNoteRelation(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	var req requests.AddNoteRelationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "target_id dan type wajib diisi"})
		return
	}

	ctx := c.Request.Context()
	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Note tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := doc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if note.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	if note.Deleted {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak dapat menambah relasi pada note di trash"})
		return
	}
	normalizeNote(&note, doc.Ref.ID)

	validated, code, msg := validateAndNormalizeRelations(ctx, userID, paramsId, []models.NoteRelation{
		{ID: req.TargetID, Type: req.Type},
	})
	if code != 0 {
		c.JSON(code, gin.H{"error": msg})
		return
	}

	rel := validated[0]
	exists := false
	for _, r := range note.NoteRelations {
		if r.ID == rel.ID {
			exists = true
			break
		}
	}

	if !exists {
		note.NoteRelations = append(note.NoteRelations, rel)
		now := time.Now().UTC()
		if _, err := docRef.Update(ctx, []firestore.Update{
			{Path: "note_relations", Value: note.NoteRelations},
			{Path: "updated_at", Value: now},
		}); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		note.UpdatedAt = now
		recordActivity(ctx, userID, "linked", note.ID, note.Title)
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Relasi note berhasil ditambahkan",
		"note":    note,
	})
}

// RemoveNoteRelation menghapus relasi ke target note dari note tertentu.
func RemoveNoteRelation(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	targetID := c.Param("targetId")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Note tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := doc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if note.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	normalizeNote(&note, doc.Ref.ID)

	filtered := make([]models.NoteRelation, 0, len(note.NoteRelations))
	for _, r := range note.NoteRelations {
		if r.ID == targetID {
			continue
		}
		filtered = append(filtered, r)
	}

	now := time.Now().UTC()
	if _, err := docRef.Update(ctx, []firestore.Update{
		{Path: "note_relations", Value: filtered},
		{Path: "updated_at", Value: now},
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	note.NoteRelations = filtered
	note.UpdatedAt = now

	c.JSON(http.StatusOK, gin.H{
		"message": "Relasi note berhasil dihapus",
		"note":    note,
	})
}

// DeleteNote menghapus note di trash secara permanen dan membersihkan relasi yang menunjuk ke note tersebut.
func DeleteNote(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var note models.Note
	if err := doc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if note.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke note ini"})
		return
	}
	if !note.Deleted {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Note harus dipindahkan ke trash terlebih dahulu sebelum dihapus permanen",
		})
		return
	}

	ops, err := cleanupRelationOps(ctx, userID, map[string]bool{paramsId: true})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	ops = append(ops, batchOp{
		ref:    docRef,
		delete: true,
	})

	if err := commitBatchOps(ctx, ops); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil dihapus",
	})
}

// EmptyTrash menghapus semua note di trash secara permanen untuk user yang sedang login dan membersihkan relasi terkait.
func EmptyTrash(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	ctx := c.Request.Context()
	iter := config.Firestore.Collection(models.NotesCollection).
		Where("user_id", "==", userID).
		Where("deleted", "==", true).
		Documents(ctx)
	defer iter.Stop()

	deletedIDs := make(map[string]bool)
	var deleteOps []batchOp

	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		deletedIDs[doc.Ref.ID] = true
		deleteOps = append(deleteOps, batchOp{
			ref:    doc.Ref,
			delete: true,
		})
	}

	if len(deletedIDs) == 0 {
		c.JSON(http.StatusOK, gin.H{
			"message": "Trash sudah kosong",
			"deleted": 0,
		})
		return
	}

	cleanupOps, err := cleanupRelationOps(ctx, userID, deletedIDs)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	ops := append(cleanupOps, deleteOps...)
	if err := commitBatchOps(ctx, ops); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Trash berhasil dikosongkan",
		"deleted": len(deletedIDs),
	})
}
