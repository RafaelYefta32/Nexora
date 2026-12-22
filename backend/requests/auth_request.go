package requests

// SyncProfileRequest merepresentasikan payload opsional saat sinkronisasi profil Firebase ke Firestore.
type SyncProfileRequest struct {
	Name *string `json:"name"`
}

// UpdateProfileRequest merepresentasikan payload pembaruan profil user.
type UpdateProfileRequest struct {
	Name string `json:"name" binding:"required"`
}
