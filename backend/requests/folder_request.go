package requests

// UpdateFolderRequest merepresentasikan payload dari frontend untuk mengubah folder.
type UpdateFolderRequest struct {
	ParentID *string `json:"parent_id"`
	Name     *string `json:"name"`
	Color    *string `json:"color"`
}
