import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";

const env = import.meta.env as Record<string, string | undefined>;

const rawConfig: Record<
  keyof Pick<
    FirebaseOptions,
    "apiKey" | "authDomain" | "projectId" | "storageBucket" | "messagingSenderId" | "appId"
  >,
  string | undefined
> = {
  apiKey: env["VITE_FIREBASE_API_KEY"]?.trim(),
  authDomain: env["VITE_FIREBASE_AUTH_DOMAIN"]?.trim(),
  projectId: env["VITE_FIREBASE_PROJECT_ID"]?.trim(),
  storageBucket: env["VITE_FIREBASE_STORAGE_BUCKET"]?.trim(),
  messagingSenderId: env["VITE_FIREBASE_MESSAGING_SENDER_ID"]?.trim(),
  appId: env["VITE_FIREBASE_APP_ID"]?.trim(),
};

const firebaseConfig: FirebaseOptions = {};
if (rawConfig.apiKey) firebaseConfig.apiKey = rawConfig.apiKey;
if (rawConfig.authDomain) firebaseConfig.authDomain = rawConfig.authDomain;
if (rawConfig.projectId) firebaseConfig.projectId = rawConfig.projectId;
if (rawConfig.storageBucket) firebaseConfig.storageBucket = rawConfig.storageBucket;
if (rawConfig.messagingSenderId) firebaseConfig.messagingSenderId = rawConfig.messagingSenderId;
if (rawConfig.appId) firebaseConfig.appId = rawConfig.appId;

const REQUIRED_KEYS: (keyof typeof rawConfig)[] = ["apiKey", "authDomain", "projectId", "appId"];

export const missingFirebaseConfigKeys = REQUIRED_KEYS.filter((k) => !rawConfig[k]);
export const isFirebaseConfigured = missingFirebaseConfigKeys.length === 0;

let cachedAuth: Auth | null = null;
let emulatorConnected = false;

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseAuth(): Auth | null {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  if (cachedAuth) return cachedAuth;

  const app = getFirebaseApp();
  if (!app) return null;

  const auth = getAuth(app);
  const emulatorUrl = env["VITE_FIREBASE_AUTH_EMULATOR_URL"]?.trim();
  if (emulatorUrl && !emulatorConnected) {
    connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
    emulatorConnected = true;
  }

  cachedAuth = auth;
  return auth;
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err && typeof err.code === "string" ? err.code : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Email atau password salah.";
    case "auth/email-already-in-use":
      return "Email sudah terdaftar. Silakan masuk menggunakan akun tersebut.";
    case "auth/invalid-email":
      return "Format email tidak valid.";
    case "auth/weak-password":
      return "Password terlalu lemah (minimal 6 karakter).";
    case "auth/too-many-requests":
      return "Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.";
    case "auth/user-disabled":
      return "Akun ini telah dinonaktifkan.";
    case "auth/popup-closed-by-user":
      return "Jendela login Google ditutup sebelum selesai.";
    case "auth/popup-blocked":
      return "Popup diblokir oleh browser. Izinkan popup untuk melanjutkan login dengan Google.";
    case "auth/operation-not-allowed":
      return "Metode login ini belum diaktifkan di Firebase Console.";
    case "auth/network-request-failed":
      return "Gagal terhubung ke server Firebase. Periksa koneksi internet Anda.";
    case "auth/account-exists-with-different-credential":
      return "Email ini sudah terdaftar dengan metode login lain.";
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return "Terjadi kesalahan autentikasi Firebase. Silakan coba lagi.";
  }
}
