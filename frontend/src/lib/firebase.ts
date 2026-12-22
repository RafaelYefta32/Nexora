import { getApp, getApps, initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from "firebase/auth";

let firebaseAuth: Auth | null = null;
let emulatorConnected = false;

export function getFirebaseAuth(): Auth {
  if (typeof window === "undefined") {
    throw new Error("Firebase Auth hanya tersedia di browser.");
  }
  if (firebaseAuth) return firebaseAuth;

  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  const missing = Object.entries(config)
    .filter(([, value]) => !value?.trim())
    .map(([key]) => `VITE_FIREBASE_${key.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}`);

  if (missing.length) {
    throw new Error(`Konfigurasi Firebase belum lengkap: ${missing.join(", ")}.`);
  }

  const app = getApps().length ? getApp() : initializeApp(config);
  firebaseAuth = getAuth(app);

  const emulatorUrl = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL?.trim();
  if (emulatorUrl && !emulatorConnected) {
    connectAuthEmulator(firebaseAuth, emulatorUrl, { disableWarnings: true });
    emulatorConnected = true;
  }

  return firebaseAuth;
}

export async function getCurrentIdToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const user = getFirebaseAuth().currentUser;
  return user ? user.getIdToken() : null;
}

export function getFirebaseAuthErrorMessage(error: unknown): string {
  const code =
    error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : "";
  const messages: Record<string, string> = {
    "auth/email-already-in-use": "Email ini sudah digunakan.",
    "auth/invalid-credential": "Email atau password salah.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/network-request-failed": "Tidak dapat terhubung ke Firebase. Periksa koneksi Anda.",
    "auth/operation-not-allowed": "Login email dan password belum diaktifkan di Firebase.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa saat.",
    "auth/user-disabled": "Akun ini dinonaktifkan.",
    "auth/weak-password": "Password terlalu lemah. Gunakan minimal 6 karakter.",
  };

  if (messages[code]) return messages[code];
  if (error instanceof Error) return error.message;
  return "Autentikasi gagal. Silakan coba lagi.";
}