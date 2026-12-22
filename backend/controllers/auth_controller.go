package controllers

import (
	"context"
	"io"
	"net/http"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"firebase.google.com/go/v4/auth"
	"example.com/pkm-app/config"
	"example.com/pkm-app/middleware"
	"example.com/pkm-app/models"
	"example.com/pkm-app/requests"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func getAuthUserID(c *gin.Context) (string, bool) {
	userID := c.GetString(middleware.AuthUserIDKey)
	if userID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Sesi tidak ditemukan, silakan login terlebih dahulu",
		})
		return "", false
	}
	return userID, true
}

func defaultDisplayName(name, email string) string {
	trimmed := strings.TrimSpace(name)
	if trimmed != "" {
		return trimmed
	}
	if at := strings.Index(email, "@"); at > 0 {
		return email[:at]
	}
	return "User"
}

func ensureUserDoc(ctx context.Context, uid string, fallbackName string) (*models.User, error) {
	docRef := config.Firestore.Collection(models.UsersCollection).Doc(uid)
	doc, err := docRef.Get(ctx)
	if err == nil {
		var user models.User
		if err := doc.DataTo(&user); err != nil {
			return nil, err
		}
		user.ID = doc.Ref.ID
		return &user, nil
	}
	if status.Code(err) != codes.NotFound {
		return nil, err
	}

	fbUser, err := config.Auth.GetUser(ctx, uid)
	if err != nil {
		return nil, err
	}

	name := defaultDisplayName(fallbackName, fbUser.Email)
	if strings.TrimSpace(fbUser.DisplayName) != "" {
		name = strings.TrimSpace(fbUser.DisplayName)
	}

	var photoURL *string
	if strings.TrimSpace(fbUser.PhotoURL) != "" {
		p := strings.TrimSpace(fbUser.PhotoURL)
		photoURL = &p
	}

	now := time.Now().UTC()
	user := models.User{
		ID:        uid,
		Name:      name,
		Email:     strings.ToLower(strings.TrimSpace(fbUser.Email)),
		PhotoURL:  photoURL,
		CreatedAt: now,
		UpdatedAt: now,
	}

	if _, err := docRef.Set(ctx, user); err != nil {
		return nil, err
	}

	return &user, nil
}

// SyncAuth menyinkronkan user Firebase Auth yang sedang login ke koleksi Firestore `users`.
func SyncAuth(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	var req requests.SyncProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil && err != io.EOF {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	requestedName := ""
	if req.Name != nil {
		requestedName = strings.TrimSpace(*req.Name)
	}

	ctx := c.Request.Context()
	user, err := ensureUserDoc(ctx, userID, requestedName)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Jika client baru register mengirim nama dan nama belum tersimpan sama, sinkronkan ke Firestore & Firebase Auth.
	if requestedName != "" && len([]rune(requestedName)) >= 2 && user.Name != requestedName {
		docRef := config.Firestore.Collection(models.UsersCollection).Doc(userID)
		now := time.Now().UTC()
		if _, err := docRef.Update(ctx, []firestore.Update{
			{Path: "name", Value: requestedName},
			{Path: "updated_at", Value: now},
		}); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		_, _ = config.Auth.UpdateUser(ctx, userID, (&auth.UserToUpdate{}).DisplayName(requestedName))
		user.Name = requestedName
		user.UpdatedAt = now
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Profil berhasil disinkronkan",
		"user":    user,
	})
}

// GetMe mengembalikan profil user yang sedang login (membuat dokumen Firestore jika belum ada).
func GetMe(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	user, err := ensureUserDoc(c.Request.Context(), userID, c.GetString(middleware.AuthUserNameKey))
	if err != nil {
		if status.Code(err) == codes.NotFound || auth.IsUserNotFound(err) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Akun Firebase tidak ditemukan"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"user": user})
}

// UpdateMe memperbarui nama tampilan user di Firebase Auth dan Firestore.
func UpdateMe(c *gin.Context) {
	userID, ok := getAuthUserID(c)
	if !ok {
		return
	}

	var req requests.UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama wajib diisi"})
		return
	}

	name := strings.TrimSpace(req.Name)
	if len([]rune(name)) < 2 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nama minimal 2 karakter"})
		return
	}

	ctx := c.Request.Context()
	if _, err := ensureUserDoc(ctx, userID, name); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if _, err := config.Auth.UpdateUser(ctx, userID, (&auth.UserToUpdate{}).DisplayName(name)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui profil Firebase: " + err.Error()})
		return
	}

	docRef := config.Firestore.Collection(models.UsersCollection).Doc(userID)
	now := time.Now().UTC()
	if _, err := docRef.Update(ctx, []firestore.Update{
		{Path: "name", Value: name},
		{Path: "updated_at", Value: now},
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	updatedDoc, err := docRef.Get(ctx)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var user models.User
	if err := updatedDoc.DataTo(&user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	user.ID = updatedDoc.Ref.ID

	c.JSON(http.StatusOK, gin.H{
		"message": "Profil berhasil diperbarui",
		"user":    user,
	})
}

// Logout mengonfirmasi logout (signOut dilakukan oleh Firebase SDK di frontend).
func Logout(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"message": "Logout berhasil",
	})
}
