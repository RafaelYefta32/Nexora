package controllers

import (
	"context"
	"log"
	"net/http"
	"sort"
	"time"

	"cloud.google.com/go/firestore"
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

type activityDoc struct {
	entry models.Activity
	ref   *firestore.DocumentRef
}

// GetActivity mengambil riwayat aktivitas terbaru untuk user yang sedang login
// sekaligus membersihkan entri lama yang melebihi batas maxActivityEntries.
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

	docs := []activityDoc{}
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
		docs = append(docs, activityDoc{entry: entry, ref: doc.Ref})
	}

	sort.Slice(docs, func(i, j int) bool {
		return docs[i].entry.At.After(docs[j].entry.At)
	})

	if len(docs) > maxActivityEntries {
		stale := docs[maxActivityEntries:]
		docs = docs[:maxActivityEntries]

		pruneOps := make([]batchOp, 0, len(stale))
		for _, d := range stale {
			pruneOps = append(pruneOps, batchOp{ref: d.ref, delete: true})
		}
		if err := commitBatchOps(ctx, pruneOps); err != nil {
			log.Printf("Gagal membersihkan aktivitas lama: %v", err)
		}
	}

	activities := make([]models.Activity, 0, len(docs))
	for _, d := range docs {
		activities = append(activities, d.entry)
	}

	c.JSON(http.StatusOK, gin.H{"activities": activities})
}
