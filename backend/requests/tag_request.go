package requests

// UpdateTagRequest merepresentasikan payload dari frontend untuk mengubah tag.
type UpdateTagRequest struct {
	Name  *string `json:"name"`
	Color *string `json:"color"`
}
