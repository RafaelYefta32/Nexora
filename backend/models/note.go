package models

import (
	"time"
	"github.com/google/uuid"
)

type Note struct {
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
	CreatedAt      time.Time  `json:"created_at" gorm:"not null;default:now()"`
	UpdatedAt      time.Time  `json:"updated_at" gorm:"not null;default:now()"`
}
