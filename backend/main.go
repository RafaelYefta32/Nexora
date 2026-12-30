package main

import (
	"log"
	"os"

	"example.com/pkm-app/config"
	"example.com/pkm-app/router"
	"github.com/joho/godotenv"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("File .env tidak ditemukan, menggunakan environment variable sistem")
	}

	config.ConnectDB()
	defer config.CloseDB()

	server := router.New()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8000"
	}

	if err := server.Run(":" + port); err != nil {
		log.Fatal("Gagal menjalankan server: ", err)
	}
}
