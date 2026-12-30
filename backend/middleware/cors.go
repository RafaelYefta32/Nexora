package middleware

import (
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
)

func normalizeOrigin(origin string) string {
	return strings.TrimRight(strings.TrimSpace(origin), "/")
}

func isLocalDevOrigin(origin string) bool {
	return strings.HasPrefix(origin, "http://localhost:") ||
		strings.HasPrefix(origin, "http://127.0.0.1:") ||
		origin == "http://localhost" ||
		origin == "http://127.0.0.1"
}

func matchWildcardOrigin(pattern, origin string) bool {
	idx := strings.Index(pattern, "*")
	if idx == -1 {
		return pattern == origin
	}
	prefix := pattern[:idx]
	suffix := pattern[idx+1:]
	return strings.HasPrefix(origin, prefix) &&
		strings.HasSuffix(origin, suffix) &&
		len(origin) >= len(prefix)+len(suffix)
}

func IsOriginAllowed(origin string) bool {
	cleanOrigin := normalizeOrigin(origin)
	if cleanOrigin == "" {
		return false
	}

	raw := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS"))
	if raw == "" {
		return isLocalDevOrigin(cleanOrigin)
	}

	for _, part := range strings.Split(raw, ",") {
		pattern := normalizeOrigin(part)
		if pattern == "" {
			continue
		}
		if pattern == "*" || matchWildcardOrigin(pattern, cleanOrigin) {
			return true
		}
	}
	return false
}

func ApplyCORSHeaders(w http.ResponseWriter, origin string) {
	if IsOriginAllowed(origin) {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Vary", "Origin")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
	}
}

func CORS() gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		ApplyCORSHeaders(c.Writer, origin)

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}
