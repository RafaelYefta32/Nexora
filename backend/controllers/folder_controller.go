package controllers

import (
	"context"
	"encoding/json"
	"net/http"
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

const firestoreBatchLimit = 450

func parentPtrEqual(a, b *string) bool {
	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

func folderNameExists(ctx context.Context, userID string, name string, parentID *string, excludeID string) (bool, error) {
	iter := config.Firestore.Collection(models.FoldersCollection).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	targetName := strings.TrimSpace(name)
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return false, err
		}
		if excludeID != "" && doc.Ref.ID == excludeID {
			continue
		}

		var folder models.Folder
		if err := doc.DataTo(&folder); err != nil {
			return false, err
		}
		if parentPtrEqual(folder.ParentID, parentID) && strings.EqualFold(strings.TrimSpace(folder.Name), targetName) {
			return true, nil
		}
	}

	return false, nil
}

// GetFolders mengambil semua folder milik user yang sedang login.
func GetFolders(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	ctx := c.Request.Context()
	iter := config.Firestore.Collection(models.FoldersCollection).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	folders := []models.Folder{}
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		var folder models.Folder
		if err := doc.DataTo(&folder); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		folder.ID = doc.Ref.ID
		folders = append(folders, folder)
	}

	c.JSON(http.StatusOK, gin.H{"folders": folders})
}

func getFolderNotes(ctx context.Context, userID string, folderID string, visited map[string]bool, notes *[]models.Note) error {
	if visited[folderID] {
		return nil
	}
	visited[folderID] = true

	// Ambil note aktif (tidak di trash) dari folder saat ini.
	noteIter := config.Firestore.Collection(models.NotesCollection).
		Where("user_id", "==", userID).
		Where("folder_id", "==", folderID).
		Where("deleted", "==", false).
		Documents(ctx)
	defer noteIter.Stop()

	for {
		doc, err := noteIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return err
		}

		var note models.Note
		if err := doc.DataTo(&note); err != nil {
			return err
		}
		normalizeNote(&note, doc.Ref.ID)
		*notes = append(*notes, note)
	}

	// Ambil child folder milik user yang sama secara rekursif.
	childIter := config.Firestore.Collection(models.FoldersCollection).
		Where("user_id", "==", userID).
		Where("parent_id", "==", folderID).
		Documents(ctx)
	defer childIter.Stop()

	var childIDs []string
	for {
		doc, err := childIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return err
		}
		childIDs = append(childIDs, doc.Ref.ID)
	}

	for _, childID := range childIDs {
		if err := getFolderNotes(ctx, userID, childID, visited, notes); err != nil {
			return err
		}
	}

	return nil
}

// GetFolderbyId mengambil detail folder beserta semua note aktif di dalamnya (termasuk sub-folder).
func GetFolderbyId(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	doc, err := config.Firestore.Collection(models.FoldersCollection).Doc(paramsId).Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Folder tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var folder models.Folder
	if err := doc.DataTo(&folder); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if folder.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke folder ini"})
		return
	}
	folder.ID = doc.Ref.ID

	notes := []models.Note{}
	visited := make(map[string]bool)
	if err := getFolderNotes(ctx, folder.UserID, folder.ID, visited, &notes); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"folder": folder,
		"notes":  notes,
	})
}

// CreateFolder membuat folder baru di Firestore.
func CreateFolder(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	var folder models.Folder
	if err := c.ShouldBindJSON(&folder); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	folder.UserID = userID
	folder.Name = strings.TrimSpace(folder.Name)
	folder.Color = strings.TrimSpace(folder.Color)
	if folder.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name tidak boleh kosong"})
		return
	}
	if folder.Color == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "color tidak boleh kosong"})
		return
	}

	ctx := c.Request.Context()

	if folder.ParentID != nil {
		if code, msg := validateFolderExists(ctx, folder.UserID, *folder.ParentID); code != 0 {
			c.JSON(code, gin.H{"error": msg})
			return
		}
	}

	exists, err := folderNameExists(ctx, folder.UserID, folder.Name, folder.ParentID, "")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if exists {
		c.JSON(http.StatusConflict, gin.H{"error": "Folder dengan nama tersebut sudah ada di lokasi ini"})
		return
	}

	now := time.Now().UTC()
	docRef := config.Firestore.Collection(models.FoldersCollection).NewDoc()
	folder.ID = docRef.ID
	folder.CreatedAt = now
	folder.UpdatedAt = now

	if _, err := docRef.Set(ctx, folder); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Folder berhasil dibuat",
		"folder":  folder,
	})
}

// UpdateFolder memperbarui data folder berdasarkan ID.
func UpdateFolder(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.FoldersCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Folder tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var existing models.Folder
	if err := doc.DataTo(&existing); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if existing.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke folder ini"})
		return
	}
	existing.ID = doc.Ref.ID

	body, err := c.GetRawData()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var input requests.UpdateFolderRequest
	if err := json.Unmarshal(body, &input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var raw map[string]json.RawMessage
	if err := json.Unmarshal(body, &raw); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	targetName := existing.Name
	targetParentID := existing.ParentID
	nameChanged := false
	parentChanged := false

	updates := []firestore.Update{}

	if _, exists := raw["name"]; exists {
		if isJSONNull(raw, "name") || input.Name == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "name tidak boleh null"})
			return
		}
		name := strings.TrimSpace(*input.Name)
		if name == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "name tidak boleh kosong"})
			return
		}
		targetName = name
		nameChanged = true
		updates = append(updates, firestore.Update{Path: "name", Value: name})
	}

	if _, exists := raw["color"]; exists {
		if isJSONNull(raw, "color") || input.Color == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "color tidak boleh null"})
			return
		}
		color := strings.TrimSpace(*input.Color)
		if color == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "color tidak boleh kosong"})
			return
		}
		updates = append(updates, firestore.Update{Path: "color", Value: color})
	}

	if _, exists := raw["parent_id"]; exists {
		if input.ParentID != nil {
			if code, msg := validateFolderExists(ctx, existing.UserID, *input.ParentID); code != 0 {
				c.JSON(code, gin.H{"error": msg})
				return
			}

			var descendants []string
			visited := make(map[string]bool)
			if err := collectDescendantFolderIDs(ctx, existing.UserID, paramsId, visited, &descendants); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			for _, descID := range descendants {
				if descID == *input.ParentID {
					c.JSON(http.StatusUnprocessableEntity, gin.H{"error": "Folder tidak boleh dipindahkan ke dalam dirinya sendiri atau sub-foldernya"})
					return
				}
			}
		}

		targetParentID = input.ParentID
		parentChanged = true
		updates = append(updates, firestore.Update{Path: "parent_id", Value: input.ParentID})
	}

	if nameChanged || parentChanged {
		dup, err := folderNameExists(ctx, existing.UserID, targetName, targetParentID, paramsId)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		if dup {
			c.JSON(http.StatusConflict, gin.H{"error": "Folder dengan nama tersebut sudah ada di lokasi ini"})
			return
		}
	}

	updates = append(updates, firestore.Update{Path: "updated_at", Value: time.Now().UTC()})

	if _, err := docRef.Update(ctx, updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	updatedDoc, err := docRef.Get(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var folder models.Folder
	if err := updatedDoc.DataTo(&folder); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	folder.ID = updatedDoc.Ref.ID

	c.JSON(http.StatusOK, gin.H{
		"message": "Folder berhasil diupdate",
		"folder":  folder,
	})
}

func collectDescendantFolderIDs(ctx context.Context, userID string, folderID string, visited map[string]bool, ids *[]string) error {
	if visited[folderID] {
		return nil
	}
	visited[folderID] = true
	*ids = append(*ids, folderID)

	childIter := config.Firestore.Collection(models.FoldersCollection).
		Where("user_id", "==", userID).
		Where("parent_id", "==", folderID).
		Documents(ctx)
	defer childIter.Stop()

	var childIDs []string
	for {
		doc, err := childIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return err
		}
		childIDs = append(childIDs, doc.Ref.ID)
	}

	for _, childID := range childIDs {
		if err := collectDescendantFolderIDs(ctx, userID, childID, visited, ids); err != nil {
			return err
		}
	}

	return nil
}

// DeleteFolder menghapus folder beserta sub-foldernya, serta melepas folder_id dari note terkait.
func DeleteFolder(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.FoldersCollection).Doc(paramsId)
	doc, err := docRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Folder tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var folder models.Folder
	if err := doc.DataTo(&folder); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if folder.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke folder ini"})
		return
	}

	var folderIDs []string
	visited := make(map[string]bool)
	if err := collectDescendantFolderIDs(ctx, folder.UserID, paramsId, visited, &folderIDs); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	now := time.Now().UTC()
	var ops []batchOp

	for _, folderID := range folderIDs {
		noteIter := config.Firestore.Collection(models.NotesCollection).
			Where("user_id", "==", folder.UserID).
			Where("folder_id", "==", folderID).
			Documents(ctx)

		for {
			noteDoc, err := noteIter.Next()
			if err == iterator.Done {
				break
			}
			if err != nil {
				noteIter.Stop()
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			ops = append(ops, batchOp{
				ref: noteDoc.Ref,
				updates: []firestore.Update{
					{Path: "folder_id", Value: nil},
					{Path: "updated_at", Value: now},
				},
			})
		}
		noteIter.Stop()
	}

	for _, folderID := range folderIDs {
		ops = append(ops, batchOp{
			ref:    config.Firestore.Collection(models.FoldersCollection).Doc(folderID),
			delete: true,
		})
	}

	if err := commitBatchOps(ctx, ops); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Folder berhasil dihapus",
	})
}

type batchOp struct {
	ref     *firestore.DocumentRef
	updates []firestore.Update
	delete  bool
}

func commitBatchOps(ctx context.Context, ops []batchOp) error {
	for start := 0; start < len(ops); start += firestoreBatchLimit {
		end := start + firestoreBatchLimit
		if end > len(ops) {
			end = len(ops)
		}

		batch := config.Firestore.Batch()
		for _, op := range ops[start:end] {
			if op.delete {
				batch.Delete(op.ref)
			} else {
				batch.Update(op.ref, op.updates)
			}
		}

		if _, err := batch.Commit(ctx); err != nil {
			return err
		}
	}
	return nil
}
