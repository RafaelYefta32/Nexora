package models

import "time"

const ActivitiesCollection = "activities"

type Activity struct {
	ID        string    `json:"id" firestore:"id"`
	UserID    string    `json:"user_id" firestore:"user_id"`
	Kind      string    `json:"kind" firestore:"kind"`
	NoteID    *string   `json:"note_id" firestore:"note_id"`
	NoteTitle string    `json:"note_title" firestore:"note_title"`
	At        time.Time `json:"at" firestore:"at"`
}
