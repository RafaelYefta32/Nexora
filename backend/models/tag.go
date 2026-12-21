package models

import "time"

const TagsCollection = "tags"

type Tag struct {
	ID        string    `json:"id" firestore:"id"`
	UserID    string    `json:"user_id" firestore:"user_id" binding:"required"`
	Name      string    `json:"name" firestore:"name" binding:"required"`
	Color     string    `json:"color" firestore:"color" binding:"required"`
	CreatedAt time.Time `json:"created_at" firestore:"created_at"`
	UpdatedAt time.Time `json:"updated_at" firestore:"updated_at"`
}
