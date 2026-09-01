package models

import(
	"time"
	// "github.com/google/uuid"
)

type NoteTag struct {
	NoteID string `json:"note_id" gorm:"type:uuid;primaryKey"`
	TagID  string `json:"tag_id" gorm:"type:uuid;primaryKey"`

	CreatedAt      time.Time  `json:"created_at" gorm:"not null;default:now()"`
}