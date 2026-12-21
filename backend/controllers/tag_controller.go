package controllers

import (
	"net/http"
	"time"

	"cloud.google.com/go/firestore"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"github.com/gin-gonic/gin"
	"google.golang.org/api/iterator"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// GetTags mengambil semua tag milik user tertentu.
func GetTags(c *gin.Context) {
	userID := c.Query("user_id")
	if userID == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "user_id wajib diisi",
		})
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
	tag.ID = doc.Ref.ID

	c.JSON(http.StatusOK, gin.H{
		"tag": tag,
	})
}

// CreateTag menambahkan tag baru ke Firestore.
func CreateTag(c *gin.Context) {
	var tag models.Tag
	if err := c.ShouldBindJSON(&tag); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	now := time.Now().UTC()
	docRef := config.Firestore.Collection(models.TagsCollection).NewDoc()
	tag.ID = docRef.ID
	tag.CreatedAt = now
	tag.UpdatedAt = now

	if _, err := docRef.Set(c.Request.Context(), tag); err != nil {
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

// DeleteTag menghapus tag secara permanen dan melepas referensinya dari note yang memakainya.
func DeleteTag(c *gin.Context) {
	paramsId := c.Param("id")
	ctx := c.Request.Context()

	tagRef := config.Firestore.Collection(models.TagsCollection).Doc(paramsId)
	if _, err := tagRef.Get(ctx); err != nil {
		if status.Code(err) == codes.NotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Tag tidak ditemukan",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	now := time.Now().UTC()
	var ops []batchOp

	noteIter := config.Firestore.Collection(models.NotesCollection).
		Where("tag_ids", "array-contains", paramsId).
		Documents(ctx)
	defer noteIter.Stop()

	for {
		doc, err := noteIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		ops = append(ops, batchOp{
			ref: doc.Ref,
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
