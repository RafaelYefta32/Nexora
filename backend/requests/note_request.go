package requests

import (
	"time"
	"github.com/google/uuid"
)

// to represent data from frontend
type CreateNoteRequest struct {
	ID             uuid.UUID  `json:"id" gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	UserID         string     `json:"user_id" gorm:"type:uuid;not null" binding:"required"`
	FolderID       *string    `json:"folder_id" gorm:"type:uuid"`
	Title          string     `json:"title" gorm:"type:varchar(255);not null" binding:"required"`
	Content        string     `json:"content" gorm:"type:text;not null;default:''" binding:"required"`
	Summary        *string    `json:"summary" gorm:"type:text" binding:"required"`
	Favorite       bool       `json:"favorite" gorm:"not null;default:false" binding:"required"`
	Deleted        bool       `json:"deleted" gorm:"not null;default:false"`
	DeletedAt      *time.Time `json:"deleted_at"`
	ReadingMinutes int        `json:"reading_minutes" gorm:"not null;default:1" binding:"required"`
	Progress       int        `json:"progress" gorm:"not null;default:0" binding:"required"`
	TagIDs         []string `json:"tag_ids"`
}

type UpdateNoteRequest struct {
	Title          string  `json:"title"`
	Content        string  `json:"content"`
	Summary        *string  `json:"summary"`
	FolderID       *string  `json:"folder_id"`
	Favorite       bool    `json:"favorite"`
	ReadingMinutes int     `json:"reading_minutes"`
	Progress       int     `json:"progress"`
	TagIDs         []string `json:"tag_ids"`
}