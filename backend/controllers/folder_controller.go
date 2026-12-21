package controllers

import (
	"context"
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

const firestoreBatchLimit = 450

// GetFolders mengambil semua folder milik user tertentu.
func GetFolders(c *gin.Context) {
	userID := c.Query("user_id")
	if userID == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "user_id wajib diisi",
		})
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

func getFolderNotes(ctx context.Context, folderID string, visited map[string]bool, notes *[]models.Note) error {
	if visited[folderID] {
		return nil
	}
	visited[folderID] = true

	// Ambil note dari folder saat ini.
	noteIter := config.Firestore.Collection(models.NotesCollection).
		Where("folder_id", "==", folderID).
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

	// Ambil child folder secara rekursif.
	childIter := config.Firestore.Collection(models.FoldersCollection).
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
		if err := getFolderNotes(ctx, childID, visited, notes); err != nil {
			return err
		}
	}

	return nil
}

// GetFolderbyId mengambil semua note di dalam folder beserta sub-foldernya.
func GetFolderbyId(c *gin.Context) {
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

	notes := []models.Note{}
	visited := make(map[string]bool)
	if err := getFolderNotes(ctx, doc.Ref.ID, visited, &notes); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"notes": notes,
	})
}

// CreateFolder membuat folder baru di Firestore.
func CreateFolder(c *gin.Context) {
	var folder models.Folder
	if err := c.ShouldBindJSON(&folder); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	now := time.Now().UTC()
	docRef := config.Firestore.Collection(models.FoldersCollection).NewDoc()
	folder.ID = docRef.ID
	folder.CreatedAt = now
	folder.UpdatedAt = now

	if _, err := docRef.Set(c.Request.Context(), folder); err != nil {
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
	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.FoldersCollection).Doc(paramsId)
	if _, err := docRef.Get(ctx); err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Folder tidak ditemukan",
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

	updates := []firestore.Update{}
	if input.Name != nil {
		updates = append(updates, firestore.Update{Path: "name", Value: *input.Name})
	}
	if input.Color != nil {
		updates = append(updates, firestore.Update{Path: "color", Value: *input.Color})
	}
	if _, exists := raw["parent_id"]; exists {
		if input.ParentID != nil && *input.ParentID == paramsId {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Folder tidak boleh menjadi parent dari dirinya sendiri"})
			return
		}
		updates = append(updates, firestore.Update{Path: "parent_id", Value: input.ParentID})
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

func collectDescendantFolderIDs(ctx context.Context, folderID string, visited map[string]bool, ids *[]string) error {
	if visited[folderID] {
		return nil
	}
	visited[folderID] = true
	*ids = append(*ids, folderID)

	childIter := config.Firestore.Collection(models.FoldersCollection).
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
		if err := collectDescendantFolderIDs(ctx, childID, visited, ids); err != nil {
			return err
		}
	}

	return nil
}

// DeleteFolder menghapus folder beserta sub-foldernya, serta melepas folder_id dari note terkait.
func DeleteFolder(c *gin.Context) {
	paramsId := c.Param("id")
	ctx := c.Request.Context()

	docRef := config.Firestore.Collection(models.FoldersCollection).Doc(paramsId)
	if _, err := docRef.Get(ctx); err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Folder tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var folderIDs []string
	visited := make(map[string]bool)
	if err := collectDescendantFolderIDs(ctx, paramsId, visited, &folderIDs); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	now := time.Now().UTC()
	var ops []batchOp

	for _, folderID := range folderIDs {
		noteIter := config.Firestore.Collection(models.NotesCollection).
			Where("folder_id", "==", folderID).
			Documents(ctx)

		for {
			doc, err := noteIter.Next()
			if err == iterator.Done {
				break
			}
			if err != nil {
				noteIter.Stop()
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			ops = append(ops, batchOp{
				ref: doc.Ref,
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
