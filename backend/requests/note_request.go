package requests

// CreateNoteRequest merepresentasikan payload dari frontend untuk membuat note baru.
type CreateNoteRequest struct {
	UserID         string   `json:"user_id" binding:"required"`
	FolderID       *string  `json:"folder_id"`
	Title          string   `json:"title" binding:"required"`
	Content        string   `json:"content"`
	Summary        *string  `json:"summary"`
	Favorite       bool     `json:"favorite"`
	ReadingMinutes int      `json:"reading_minutes"`
	Progress       int      `json:"progress"`
	TagIDs         []string `json:"tag_ids"`
}

// UpdateNoteRequest merepresentasikan payload dari frontend untuk mengubah note.
type UpdateNoteRequest struct {
	Title          *string  `json:"title"`
	Content        *string  `json:"content"`
	Summary        *string  `json:"summary"`
	FolderID       *string  `json:"folder_id"`
	Favorite       *bool    `json:"favorite"`
	ReadingMinutes *int     `json:"reading_minutes"`
	Progress       *int     `json:"progress"`
	TagIDs         []string `json:"tag_ids"`
}
