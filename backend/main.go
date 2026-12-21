package main

import (
	"log"
	"os"

	"example.com/pkm-app/config"
	"example.com/pkm-app/controllers"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("File .env tidak ditemukan, menggunakan environment variable sistem")
	}

	config.ConnectDB()
	defer config.CloseDB()

	server := gin.Default()

	api := server.Group("/api")
	{
		// notes
		api.GET("/v1/notes", controllers.GetNotes)
		api.GET("/v1/deleted-notes", controllers.GetDeletedNotes)
		api.GET("/v1/notes/:id", controllers.GetNotebyId)
		api.POST("/v1/notes", controllers.CreateNote)
		api.PUT("/v1/notes/:id", controllers.UpdateNote)
		api.PATCH("/v1/notes/:id/trash", controllers.TrashNote)
		api.PATCH("/v1/notes/:id/fav", controllers.FavNote)
		api.DELETE("/v1/notes/:id/delete", controllers.DeleteNote)

		// tag
		api.GET("/v1/tags", controllers.GetTags)
		api.GET("/v1/tags/:id", controllers.GetTagbyId)
		api.POST("/v1/tags", controllers.CreateTag)
		api.DELETE("/v1/tags/:id/delete", controllers.DeleteTag)

		// folder
		api.GET("/v1/folders", controllers.GetFolders)
		api.GET("/v1/folders/:id", controllers.GetFolderbyId)
		api.POST("/v1/folders", controllers.CreateFolder)
		api.PUT("/v1/folders/:id", controllers.UpdateFolder)
		api.DELETE("/v1/folders/:id", controllers.DeleteFolder)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8000"
	}

	server.Run(":" + port)
}
