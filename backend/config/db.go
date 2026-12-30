package config

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"

	"cloud.google.com/go/firestore"
	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/auth"
	"google.golang.org/api/option"
)

var (
	Firestore *firestore.Client
	Auth      *auth.Client
	connectMu sync.Mutex
)

func parseCredentialsJSON(raw string) ([]byte, string, error) {
	trimmed := strings.TrimSpace(raw)
	if len(trimmed) >= 2 {
		if (trimmed[0] == '"' && trimmed[len(trimmed)-1] == '"') ||
			(trimmed[0] == '\'' && trimmed[len(trimmed)-1] == '\'') {
			trimmed = strings.TrimSpace(trimmed[1 : len(trimmed)-1])
		}
	}

	var credBytes []byte
	if strings.HasPrefix(trimmed, "{") {
		credBytes = []byte(trimmed)
	} else {
		decoded, err := base64.StdEncoding.DecodeString(trimmed)
		if err != nil {
			return nil, "", errors.New("FIREBASE_CREDENTIALS_JSON bukan JSON valid maupun Base64 valid")
		}
		credBytes = decoded
	}

	var meta struct {
		ProjectID string `json:"project_id"`
	}
	if err := json.Unmarshal(credBytes, &meta); err != nil {
		return nil, "", fmt.Errorf("isi FIREBASE_CREDENTIALS_JSON tidak valid: %w", err)
	}

	return credBytes, strings.TrimSpace(meta.ProjectID), nil
}

func looksLikeInlineCredentials(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if len(trimmed) >= 2 &&
		((trimmed[0] == '"' && trimmed[len(trimmed)-1] == '"') ||
			(trimmed[0] == '\'' && trimmed[len(trimmed)-1] == '\'')) {
		trimmed = strings.TrimSpace(trimmed[1 : len(trimmed)-1])
	}
	return strings.HasPrefix(trimmed, "{") || len(trimmed) > 260
}

// ConnectDBErr menginisialisasi klien Firestore dan Firebase Auth secara aman (idempotent).
// Mendukung FIREBASE_CREDENTIALS_JSON (untuk Vercel/cloud), FIREBASE_CREDENTIALS_FILE (lokal),
// maupun emulator lokal.
func ConnectDBErr() error {
	connectMu.Lock()
	defer connectMu.Unlock()

	if Firestore != nil && Auth != nil {
		return nil
	}

	ctx := context.Background()

	projectID := strings.TrimSpace(os.Getenv("FIREBASE_PROJECT_ID"))
	credJSON := strings.TrimSpace(os.Getenv("FIREBASE_CREDENTIALS_JSON"))
	credFile := strings.TrimSpace(os.Getenv("FIREBASE_CREDENTIALS_FILE"))
	emulatorHost := strings.TrimSpace(os.Getenv("FIRESTORE_EMULATOR_HOST"))
	authEmulatorHost := strings.TrimSpace(os.Getenv("FIREBASE_AUTH_EMULATOR_HOST"))

	// Jika isi JSON ditempel ke FIREBASE_CREDENTIALS_FILE, proses otomatis sebagai JSON inline.
	if credJSON == "" && credFile != "" && looksLikeInlineCredentials(credFile) {
		credJSON = credFile
		credFile = ""
	}

	var opts []option.ClientOption
	if credJSON != "" && (emulatorHost == "" || authEmulatorHost == "") {
		credBytes, detectedProjectID, err := parseCredentialsJSON(credJSON)
		if err != nil {
			return err
		}
		if projectID == "" && detectedProjectID != "" {
			projectID = detectedProjectID
		}
		opts = append(opts, option.WithCredentialsJSON(credBytes))
	} else if credFile != "" && (emulatorHost == "" || authEmulatorHost == "") {
		if _, err := os.Stat(credFile); err != nil {
			return fmt.Errorf("file kredensial tidak ditemukan di path %q (gunakan FIREBASE_CREDENTIALS_JSON saat deploy di Vercel)", credFile)
		}
		opts = append(opts, option.WithCredentialsFile(credFile))
	}

	var conf *firebase.Config
	if projectID != "" {
		conf = &firebase.Config{ProjectID: projectID}
	}

	if emulatorHost != "" && Firestore == nil {
		if projectID == "" {
			return errors.New("FIREBASE_PROJECT_ID wajib diisi saat menggunakan FIRESTORE_EMULATOR_HOST")
		}

		fsClient, err := firestore.NewClient(ctx, projectID)
		if err != nil {
			return fmt.Errorf("gagal terkoneksi ke Firestore Emulator: %w", err)
		}
		Firestore = fsClient
		log.Printf("Berhasil terkoneksi ke Firestore Emulator (%s, project: %s)!\n", emulatorHost, projectID)
	}

	app, err := firebase.NewApp(ctx, conf, opts...)
	if err != nil {
		return fmt.Errorf("gagal inisialisasi Firebase App: %w", err)
	}

	if Firestore == nil {
		fsClient, err := app.Firestore(ctx)
		if err != nil {
			return fmt.Errorf("gagal terkoneksi ke Cloud Firestore: %w", err)
		}
		Firestore = fsClient
		log.Println("Berhasil terkoneksi ke Cloud Firestore!")
	}

	if Auth == nil {
		authClient, err := app.Auth(ctx)
		if err != nil {
			return fmt.Errorf("gagal inisialisasi Firebase Auth: %w", err)
		}
		Auth = authClient
		if authEmulatorHost != "" {
			log.Printf("Berhasil terkoneksi ke Firebase Auth Emulator (%s)!\n", authEmulatorHost)
		} else {
			log.Println("Berhasil terkoneksi ke Firebase Auth!")
		}
	}

	return nil
}

func ConnectDB() {
	if err := ConnectDBErr(); err != nil {
		log.Fatal(err)
	}
}

func CloseDB() {
	connectMu.Lock()
	defer connectMu.Unlock()

	if Firestore == nil {
		return
	}
	if err := Firestore.Close(); err != nil {
		log.Printf("Gagal menutup koneksi Firestore: %v", err)
	}
	Firestore = nil
}
