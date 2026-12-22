package controllers

import (
	"context"
	"log"
	"net/http"
	"sort"
	"time"

	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"github.com/gin-gonic/gin"
	"google.golang.org/api/iterator"
)

const maxActivityEntries = 40

func recordActivity(ctx context.Context, userID, kind, noteID, noteTitle string) {
	docRef := config.Firestore.Collection(models.ActivitiesCollection).NewDoc()
	var noteIDPtr *string
	if noteID != "" {
		n := noteID
		noteIDPtr = &n
	}

	entry := models.Activity{
		ID:        docRef.ID,
		UserID:    userID,
		Kind:      kind,
		NoteID:    noteIDPtr,
		NoteTitle: noteTitle,
		At:        time.Now().UTC(),
	}

	if _, err := docRef.Set(ctx, entry); err != nil {
		log.Printf("Gagal mencatat aktivitas (%s): %v", kind, err)
	}
}

// GetActivity mengambil riwayat aktivitas terbaru untuk user yang sedang login.
func GetActivity(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	ctx := c.Request.Context()
	iter := config.Firestore.Collection(models.ActivitiesCollection).
		Where("user_id", "==", userID).
		Documents(ctx)
	defer iter.Stop()

	activities := []models.Activity{}
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		var entry models.Activity
		if err := doc.DataTo(&entry); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		entry.ID = doc.Ref.ID
		activities = append(activities, entry)
	}

	sort.Slice(activities, func(i, j int) bool {
		return activities[i].At.After(activities[j].At)
	})

	if len(activities) > maxActivityEntries {
		activities = activities[:maxActivityEntries]
	}

	c.JSON(http.StatusOK, gin.H{"activities": activities})
}
