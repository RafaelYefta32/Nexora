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

func normalizeTagName(name string) string {
	return strings.Join(strings.Fields(strings.ToLower(strings.TrimSpace(name))), "-")
}

func tagNameExists(ctx context.Context, userID string, normalizedName string, excludeID string) (bool, error) {
	iter := config.Firestore.Collection(models.TagsCollection).
		Where("user_id", "==", userID).
		Where("name", "==", normalizedName).
		Documents(ctx)
	defer iter.Stop()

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
		return true, nil
	}

	return false, nil
}

// GetTags mengambil semua tag milik user yang sedang login.
func GetTags(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	ctx := c.Request.Context()
	iter := config.Firestore.Collection(models.TagsCollection).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	tags := []models.Tag{}
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		var tag models.Tag
		if err := doc.DataTo(&tag); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		tag.ID = doc.Ref.ID
		tags = append(tags, tag)
	}

	c.JSON(http.StatusOK, gin.H{"tags": tags})
}

// GetTagbyId mengambil detail satu tag berdasarkan ID.
func GetTagbyId(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	doc, err := config.Firestore.Collection(models.TagsCollection).Doc(paramsId).Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Tag tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var tag models.Tag
	if err := doc.DataTo(&tag); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if tag.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke tag ini"})
		return
	}
	tag.ID = doc.Ref.ID

	c.JSON(http.StatusOK, gin.H{
		"tag": tag,
	})
}

// CreateTag menambahkan tag baru ke Firestore.
func CreateTag(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	var tag models.Tag
	if err := c.ShouldBindJSON(&tag); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	tag.UserID = userID
	tag.Name = normalizeTagName(tag.Name)
	tag.Color = strings.TrimSpace(tag.Color)
	if tag.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name tidak boleh kosong"})
		return
	}
	if tag.Color == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "color tidak boleh kosong"})
		return
	}

	ctx := c.Request.Context()
	exists, err := tagNameExists(ctx, tag.UserID, tag.Name, "")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if exists {
		c.JSON(http.StatusConflict, gin.H{"error": "Tag dengan nama tersebut sudah ada"})
		return
	}

	now := time.Now().UTC()
	docRef := config.Firestore.Collection(models.TagsCollection).NewDoc()
	tag.ID = docRef.ID
	tag.CreatedAt = now
	tag.UpdatedAt = now

	if _, err := docRef.Set(ctx, tag); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Tag berhasil dibuat",
		"tag":     tag,
	})
}

// UpdateTag memperbarui nama atau warna tag berdasarkan ID.
func UpdateTag(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	tagRef := config.Firestore.Collection(models.TagsCollection).Doc(paramsId)
	doc, err := tagRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Tag tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var existing models.Tag
	if err := doc.DataTo(&existing); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if existing.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke tag ini"})
		return
	}
	existing.ID = doc.Ref.ID

	body, err := c.GetRawData()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var input requests.UpdateTagRequest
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

	if _, exists := raw["name"]; exists {
		if isJSONNull(raw, "name") || input.Name == nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "name tidak boleh null"})
			return
		}
		name := normalizeTagName(*input.Name)
		if name == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "name tidak boleh kosong"})
			return
		}
		dup, err := tagNameExists(ctx, existing.UserID, name, paramsId)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		if dup {
			c.JSON(http.StatusConflict, gin.H{"error": "Tag dengan nama tersebut sudah ada"})
			return
		}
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

	updates = append(updates, firestore.Update{Path: "updated_at", Value: time.Now().UTC()})

	if _, err := tagRef.Update(ctx, updates); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	updatedDoc, err := tagRef.Get(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var tag models.Tag
	if err := updatedDoc.DataTo(&tag); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	tag.ID = updatedDoc.Ref.ID

	c.JSON(http.StatusOK, gin.H{
		"message": "Tag berhasil diupdate",
		"tag":     tag,
	})
}

// DeleteTag menghapus tag secara permanen dan melepas referensinya dari note yang memakainya.
func DeleteTag(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	paramsId := c.Param("id")
	ctx := c.Request.Context()

	tagRef := config.Firestore.Collection(models.TagsCollection).Doc(paramsId)
	doc, err := tagRef.Get(ctx)
	if err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Tag tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var tag models.Tag
	if err := doc.DataTo(&tag); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if tag.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda tidak memiliki akses ke tag ini"})
		return
	}

	now := time.Now().UTC()
	var ops []batchOp

	noteIter := config.Firestore.Collection(models.NotesCollection).
		Where("user_id", "==", tag.UserID).
		Where("tag_ids", "array-contains", paramsId).
		Documents(ctx)
	defer noteIter.Stop()

	for {
		noteDoc, err := noteIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		ops = append(ops, batchOp{
			ref: noteDoc.Ref,
			updates: []firestore.Update{
				{Path: "tag_ids", Value: firestore.ArrayRemove(paramsId)},
				{Path: "updated_at", Value: now},
			},
		})
	}

	ops = append(ops, batchOp{
		ref:    tagRef,
		delete: true,
	})

	if err := commitBatchOps(ctx, ops); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Tag berhasil dihapus",
	})
}
