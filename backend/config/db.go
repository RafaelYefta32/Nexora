package config

import (
	"context"
	"log"
	"os"

	"cloud.google.com/go/firestore"
	firebase "firebase.google.com/go/v4"
	"google.golang.org/api/option"
)

var Firestore *firestore.Client

func ConnectDB() {
	ctx := context.Background()

	projectID := os.Getenv("FIREBASE_PROJECT_ID")
	credFile := os.Getenv("FIREBASE_CREDENTIALS_FILE")
	emulatorHost := os.Getenv("FIRESTORE_EMULATOR_HOST")

	if emulatorHost != "" {
		if projectID == "" {
			log.Fatal("FIREBASE_PROJECT_ID wajib diisi saat menggunakan FIRESTORE_EMULATOR_HOST")
		}

		client, err := firestore.NewClient(ctx, projectID)
		if err != nil {
			log.Fatal("Gagal terkoneksi ke Firestore Emulator: ", err)
		}

		Firestore = client
		log.Printf("Berhasil terkoneksi ke Firestore Emulator (%s, project: %s)!\n", emulatorHost, projectID)
		return
	}

	var conf *firebase.Config
	if projectID != "" {
		conf = &firebase.Config{ProjectID: projectID}
	}

	var opts []option.ClientOption
	if credFile != "" {
		opts = append(opts, option.WithCredentialsFile(credFile))
	}

	app, err := firebase.NewApp(ctx, conf, opts...)
	if err != nil {
		log.Fatal("Gagal inisialisasi Firebase App: ", err)
	}

	client, err := app.Firestore(ctx)
	if err != nil {
		log.Fatal("Gagal terkoneksi ke Cloud Firestore: ", err)
	}

	Firestore = client
	log.Println("Berhasil terkoneksi ke Cloud Firestore!")
}

func CloseDB() {
	if Firestore == nil {
		return
	}
	if err := Firestore.Close(); err != nil {
		log.Printf("Gagal menutup koneksi Firestore: %v", err)
	}
}
