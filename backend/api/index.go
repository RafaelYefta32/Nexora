package handler

import (
	"encoding/json"
	"net/http"
	"strings"
	"sync"

	"example.com/pkm-app/config"
	"example.com/pkm-app/middleware"
	"example.com/pkm-app/router"
	"github.com/gin-gonic/gin"
)

var (
	engineOnce sync.Once
	engine     *gin.Engine
)

func getEngine() *gin.Engine {
	engineOnce.Do(func() {
		engine = router.New()
	})
	return engine
}

func isPublicHealthPath(path string) bool {
	return path == "/" || path == "" || path == "/api/health" || path == "/api/index"
}

// Handler adalah entrypoint Vercel Go Serverless Function.
func Handler(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/api/index" {
		r.URL.Path = "/"
	}

	// Tangani preflight CORS dan health check tanpa perlu menunggu koneksi Firebase.
	if r.Method == http.MethodOptions || isPublicHealthPath(strings.TrimRight(r.URL.Path, "/")) {
		getEngine().ServeHTTP(w, r)
		return
	}

	if err := config.ConnectDBErr(); err != nil {
		middleware.ApplyCORSHeaders(w, r.Header.Get("Origin"))
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]string{
			"error": "Konfigurasi Firebase backend belum siap: " + err.Error(),
		})
		return
	}

	getEngine().ServeHTTP(w, r)
}
