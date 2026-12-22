package config

import (
	"context"
	"log"
	"os"

	"cloud.google.com/go/firestore"
	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/auth"
	"google.golang.org/api/option"
)

var (
	Firestore *firestore.Client
	Auth      *auth.Client
)

func ConnectDB() {
	ctx := context.Background()

	projectID := os.Getenv("FIREBASE_PROJECT_ID")
	credFile := os.Getenv("FIREBASE_CREDENTIALS_FILE")
	emulatorHost := os.Getenv("FIRESTORE_EMULATOR_HOST")
	authEmulatorHost := os.Getenv("FIREBASE_AUTH_EMULATOR_HOST")

	var conf *firebase.Config
	if projectID != "" {
		conf = &firebase.Config{ProjectID: projectID}
	}

	var opts []option.ClientOption
	if emulatorHost == "" && authEmulatorHost == "" && credFile != "" {
		opts = append(opts, option.WithCredentialsFile(credFile))
	} else if credFile != "" && (emulatorHost == "" || authEmulatorHost == "") {
		opts = append(opts, option.WithCredentialsFile(credFile))
	}

	if emulatorHost != "" {
		if projectID == "" {
			log.Fatal("FIREBASE_PROJECT_ID wajib diisi saat menggunakan FIRESTORE_EMULATOR_HOST")
		}

		fsClient, err := firestore.NewClient(ctx, projectID)
		if err != nil {
			log.Fatal("Gagal terkoneksi ke Firestore Emulator: ", err)
		}
		Firestore = fsClient
		log.Printf("Berhasil terkoneksi ke Firestore Emulator (%s, project: %s)!\n", emulatorHost, projectID)
	}

	app, err := firebase.NewApp(ctx, conf, opts...)
	if err != nil {
		log.Fatal("Gagal inisialisasi Firebase App: ", err)
	}

	if Firestore == nil {
		fsClient, err := app.Firestore(ctx)
		if err != nil {
			log.Fatal("Gagal terkoneksi ke Cloud Firestore: ", err)
		}
		Firestore = fsClient
		log.Println("Berhasil terkoneksi ke Cloud Firestore!")
	}

	authClient, err := app.Auth(ctx)
	if err != nil {
		log.Fatal("Gagal inisialisasi Firebase Auth: ", err)
	}
	Auth = authClient
	if authEmulatorHost != "" {
		log.Printf("Berhasil terkoneksi ke Firebase Auth Emulator (%s)!\n", authEmulatorHost)
	} else {
		log.Println("Berhasil terkoneksi ke Firebase Auth!")
	}
}

func CloseDB() {
	if Firestore == nil {
		return
	}
	if err := Firestore.Close(); err != nil {
		log.Printf("Gagal menutup koneksi Firestore: %v", err)
	}
}
