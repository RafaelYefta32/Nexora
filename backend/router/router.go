package router

import (
	"net/http"
	"os"

	"example.com/pkm-app/controllers"
	"example.com/pkm-app/middleware"
	"github.com/gin-gonic/gin"
)

// New membangun instance Gin router lengkap untuk server lokal maupun Vercel Serverless.
func New() *gin.Engine {
	if os.Getenv("GIN_MODE") == "" && os.Getenv("VERCEL") != "" {
		gin.SetMode(gin.ReleaseMode)
	}

	server := gin.Default()
	server.Use(middleware.CORS())

	server.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"service": "nexora-backend",
			"status":  "ok",
		})
	})

	api := server.Group("/api")
	{
		api.GET("/health", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"status": "ok"})
		})

		v1 := api.Group("/v1")
		v1.Use(middleware.AuthRequired())
		{
			// auth profile
			v1.POST("/auth/sync", controllers.SyncAuth)
			v1.GET("/auth/me", controllers.GetMe)
			v1.PUT("/auth/me", controllers.UpdateMe)
			v1.POST("/auth/logout", controllers.Logout)

			// notes
			v1.GET("/notes", controllers.GetNotes)
			v1.GET("/deleted-notes", controllers.GetDeletedNotes)
			v1.DELETE("/deleted-notes", controllers.EmptyTrash)
			v1.GET("/notes/:id", controllers.GetNotebyId)
			v1.POST("/notes", controllers.CreateNote)
			v1.PUT("/notes/:id", controllers.UpdateNote)
			v1.PATCH("/notes/:id/trash", controllers.TrashNote)
			v1.PATCH("/notes/:id/fav", controllers.FavNote)
			v1.DELETE("/notes/:id/delete", controllers.DeleteNote)

			// note relations
			v1.POST("/notes/:id/relations", controllers.AddNoteRelation)
			v1.DELETE("/notes/:id/relations/:targetId", controllers.RemoveNoteRelation)

			// tag
			v1.GET("/tags", controllers.GetTags)
			v1.GET("/tags/:id", controllers.GetTagbyId)
			v1.POST("/tags", controllers.CreateTag)
			v1.PUT("/tags/:id", controllers.UpdateTag)
			v1.DELETE("/tags/:id/delete", controllers.DeleteTag)

			// folder
			v1.GET("/folders", controllers.GetFolders)
			v1.GET("/folders/:id", controllers.GetFolderbyId)
			v1.POST("/folders", controllers.CreateFolder)
			v1.PUT("/folders/:id", controllers.UpdateFolder)
			v1.DELETE("/folders/:id", controllers.DeleteFolder)

			// activity
			v1.GET("/activity", controllers.GetActivity)
		}
	}

	return server
}
