package controllers

import (
	"encoding/json"
	"net/http"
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

func normalizeNote(note *models.Note, docID string) {
	note.ID = docID
	if note.TagIDs == nil {
		note.TagIDs = []string{}
	}
}

// GetNotes mengambil semua note yang belum dihapus untuk user tertentu.
func GetNotes(c *gin.Context) {
	userID := c.Query("user_id")
	if userID == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "user_id wajib diisi",
		})
		return
	}

	ctx := c.Request.Context()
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
		notes = append(notes, note)
	}

	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

// GetNotebyId mengambil detail satu note berdasarkan ID dokumen Firestore.
func GetNotebyId(c *gin.Context) {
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
	normalizeNote(&note, doc.Ref.ID)

	c.JSON(http.StatusOK, gin.H{
		"note": note,
	})
}

// mengambil semua note yang berada di trash untuk user tertentu.
func GetDeletedNotes(c *gin.Context) {
	userID := c.Query("user_id")
	if userID == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "user_id wajib diisi",
		})
		return
	}

	ctx := c.Request.Context()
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
		notes = append(notes, note)
	}

	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

// CreateNote membuat note baru dengan tag_ids tersimpan langsung di dokumen Note.
func CreateNote(c *gin.Context) {
	var request requests.CreateNoteRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	tagIDs := request.TagIDs
	if tagIDs == nil {
		tagIDs = []string{}
	} else {
		for _, tagID := range tagIDs {
			if _, err := config.Firestore.Collection(models.TagsCollection).Doc(tagID).Get(c.Request.Context()); err != nil {
				if status.Code(err) == codes.NotFound {
					c.JSON(http.StatusNotFound, gin.H{
						"error": "Tag tidak ditemukan",
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
		}
	}

	readingMinutes := request.ReadingMinutes
	if readingMinutes <= 0 {
		readingMinutes = 1
	}

	now := time.Now().UTC()
	docRef := config.Firestore.Collection(models.NotesCollection).NewDoc()

	note := models.Note{
		ID:             docRef.ID,
		UserID:         request.UserID,
		FolderID:       request.FolderID,
		TagIDs:         tagIDs,
		Title:          request.Title,
		Content:        request.Content,
		Summary:        request.Summary,
		Favorite:       request.Favorite,
		Deleted:        false,
		DeletedAt:      nil,
		ReadingMinutes: readingMinutes,
		Progress:       request.Progress,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	if _, err := docRef.Set(c.Request.Context(), note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Note berhasil dibuat",
		"note":    note,
	})
}

// UpdateNote memperbarui field note yang dikirim dalam payload (termasuk tag_ids).
func UpdateNote(c *gin.Context) {
	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	if _, err := docRef.Get(ctx); err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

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

	if request.Title != nil {
		updates = append(updates, firestore.Update{Path: "title", Value: *request.Title})
	}
	if request.Content != nil {
		updates = append(updates, firestore.Update{Path: "content", Value: *request.Content})
	}
	if _, exists := raw["summary"]; exists {
		updates = append(updates, firestore.Update{Path: "summary", Value: request.Summary})
	}
	if _, exists := raw["folder_id"]; exists {
		updates = append(updates, firestore.Update{Path: "folder_id", Value: request.FolderID})
	}
	if request.Favorite != nil {
		updates = append(updates, firestore.Update{Path: "favorite", Value: *request.Favorite})
	}
	if request.ReadingMinutes != nil {
		updates = append(updates, firestore.Update{Path: "reading_minutes", Value: *request.ReadingMinutes})
	}
	if request.Progress != nil {
		updates = append(updates, firestore.Update{Path: "progress", Value: *request.Progress})
	}
	if _, exists := raw["tag_ids"]; exists {
		tagIDs := request.TagIDs
		if tagIDs == nil {
			tagIDs = []string{}
		}
		updates = append(updates, firestore.Update{Path: "tag_ids", Value: tagIDs})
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

	var note models.Note
	if err := updatedDoc.DataTo(&note); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	normalizeNote(&note, updatedDoc.Ref.ID)

	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil diupdate",
		"note":    note,
	})
}

// FavNote mengubah status favorite note (toggle favorite / unfavorite).
func FavNote(c *gin.Context) {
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
	if !newFav {
		message = "Note berhasil dihapus dari favorite"
	}

	c.JSON(http.StatusOK, gin.H{
		"message": message,
		"note":    note,
	})
}

// TrashNote memindahkan note ke trash atau mengembalikannya (restore).
func TrashNote(c *gin.Context) {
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
	normalizeNote(&note, doc.Ref.ID)

	now := time.Now().UTC()
	var (
		newDeleted   bool
		newDeletedAt *time.Time
		message      string
	)

	if note.Deleted {
		newDeleted = false
		newDeletedAt = nil
		message = "Note berhasil dikembalikan dari trash"
	} else {
		newDeleted = true
		newDeletedAt = &now
		message = "Note berhasil dipindahkan ke trash"
	}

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

	c.JSON(http.StatusOK, gin.H{
		"message": message,
		"note":    note,
	})
}

// DeleteNote menghapus note secara permanen dari Firestore.
func DeleteNote(c *gin.Context) {
	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.NotesCollection).Doc(paramsId)
	if _, err := docRef.Get(ctx); err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Note tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if _, err := docRef.Delete(ctx); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil dihapus",
	})
}
