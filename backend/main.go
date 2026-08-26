package main

import (
	"log"

	"example.com/pkm-app/config"
	"example.com/pkm-app/controllers"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

func main(){
	err := godotenv.Load()
	if err != nil {
		log.Fatal("Gagal memuat file .env")
	}

	config.ConnectDB()

	server := gin.Default()

	api := server.Group("/api")
	{
		api.GET("/v1/notes", controllers.GetNotes)
		api.POST("/v1/notes", controllers.CreateNote)
		api.PATCH("/v1/notes/:id/trash", controllers.MoveToTrash)
	}

	server.Run(":8000")
}
