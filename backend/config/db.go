package config

import (
	"log"
	"os"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var DB *gorm.DB

func ConnectDB(){
	dsn := os.Getenv("DATABASE_URI")
	if dsn == ""{
		log.Fatal("Environment variabel belum diisi")
	}

	database, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})

	if err != nil{
		log.Fatal("Gagal terkoneksi ke database: ", err)
	}

	DB = database
	log.Println("Berhasil terkoneksi ke database!")
}