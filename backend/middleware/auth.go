package middleware

import (
	"net/http"
	"strings"

	"example.com/pkm-app/config"
	"github.com/gin-gonic/gin"
)

const (
	AuthUserIDKey    = "user_id"
	AuthUserEmailKey = "user_email"
	AuthUserNameKey  = "user_name"
)

func AuthRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
		if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Sesi Firebase tidak ditemukan, silakan login terlebih dahulu",
			})
			return
		}

		idToken := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
		if idToken == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Token Firebase tidak valid",
			})
			return
		}

		if config.Auth == nil {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "Firebase Auth belum diinisialisasi di server",
			})
			return
		}

		decoded, err := config.Auth.VerifyIDToken(c.Request.Context(), idToken)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Sesi Firebase tidak valid atau sudah kedaluwarsa, silakan login kembali",
			})
			return
		}

		c.Set(AuthUserIDKey, decoded.UID)
		if email, ok := decoded.Claims["email"].(string); ok {
			c.Set(AuthUserEmailKey, email)
		}
		if name, ok := decoded.Claims["name"].(string); ok {
			c.Set(AuthUserNameKey, name)
		}

		c.Next()
	}
}
