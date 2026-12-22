package models

import (
	"time"
)

const NotesCollection = "notes"

type NoteRelation struct {
	ID   string `json:"id" firestore:"id"`
	Type string `json:"type" firestore:"type"`
}

var ValidRelationTypes = map[string]bool{
	"related":      true,
	"prerequisite": true,
	"extends":      true,
	"reference":    true,
}

type Note struct {
	ID             string         `json:"id" firestore:"id"`
	UserID         string         `json:"user_id" firestore:"user_id"`
	FolderID       *string        `json:"folder_id" firestore:"folder_id"`
	TagIDs         []string       `json:"tag_ids" firestore:"tag_ids"`
	NoteRelations  []NoteRelation `json:"note_relations" firestore:"note_relations"`
	Title          string         `json:"title" firestore:"title" binding:"required"`
	Content        string         `json:"content" firestore:"content"`
	Summary        *string        `json:"summary" firestore:"summary"`
	Favorite       bool           `json:"favorite" firestore:"favorite"`
	Deleted        bool           `json:"deleted" firestore:"deleted"`
	DeletedAt      *time.Time     `json:"deleted_at" firestore:"deleted_at"`
	ReadingMinutes int            `json:"reading_minutes" firestore:"reading_minutes"`
	Progress       int            `json:"progress" firestore:"progress"`
	CreatedAt      time.Time      `json:"created_at" firestore:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at" firestore:"updated_at"`
}
