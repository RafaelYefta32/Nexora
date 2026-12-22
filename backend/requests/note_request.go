package requests

import "example.com/pkm-app/models"

// CreateNoteRequest merepresentasikan payload dari frontend untuk membuat note baru.
type CreateNoteRequest struct {
	FolderID       *string               `json:"folder_id"`
	Title          string                `json:"title" binding:"required"`
	Content        string                `json:"content"`
	Summary        *string               `json:"summary"`
	Favorite       bool                  `json:"favorite"`
	ReadingMinutes int                   `json:"reading_minutes"`
	Progress       int                   `json:"progress"`
	TagIDs         []string              `json:"tag_ids"`
	NoteRelations  []models.NoteRelation `json:"note_relations"`
}

// UpdateNoteRequest merepresentasikan payload dari frontend untuk mengubah note.
type UpdateNoteRequest struct {
	Title          *string               `json:"title"`
	Content        *string               `json:"content"`
	Summary        *string               `json:"summary"`
	FolderID       *string               `json:"folder_id"`
	Favorite       *bool                 `json:"favorite"`
	ReadingMinutes *int                  `json:"reading_minutes"`
	Progress       *int                  `json:"progress"`
	TagIDs         []string              `json:"tag_ids"`
	NoteRelations  []models.NoteRelation `json:"note_relations"`
}

// TrashNoteRequest merepresentasikan payload opsional untuk menentukan status trash secara eksplisit.
type TrashNoteRequest struct {
	Deleted *bool `json:"deleted"`
}

// AddNoteRelationRequest merepresentasikan payload untuk menambahkan relasi antar note.
type AddNoteRelationRequest struct {
	TargetID string `json:"target_id" binding:"required"`
	Type     string `json:"type" binding:"required"`
}
