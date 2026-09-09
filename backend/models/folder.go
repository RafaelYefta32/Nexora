package models

import(
	"time"
	"github.com/google/uuid"
)

type Folder struct{
	ID uuid.UUID `json:"id" gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	UserID string `json:"user_id" gorm:"type:uuid;not null" binding:"required"`
	ParentID *uuid.UUID `json:"parent_id" gorm:"type:uuid"`
	Name string `json:"name" gorm:"type:varchar(255);not null" binding:"required"`
	Color string `json:"color" gorm:"type:varchar(255);not null" binding:"required"`
	CreatedAt      time.Time  `json:"created_at" gorm:"not null;default:now()"`
	UpdatedAt      time.Time  `json:"updated_at" gorm:"not null;default:now()"`

	Children []Folder `json:"children" gorm:"foreignKey:ParentID"`
    Notes    []Note   `json:"notes" gorm:"foreignKey:FolderID"`
}