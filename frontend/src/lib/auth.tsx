import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { authApi, setTokenProvider } from "./api";
import { setUnauthorizedHandler } from "./api/client";
import { getFirebaseAuth, isFirebaseConfigured } from "./firebase";
import type { User } from "./types";

interface AuthContextValue {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: () => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  resetPassword: (email: string) => Promise<void>;
  updateProfile: (name: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function fallbackUserFromFirebase(fbUser: FirebaseUser, nameOverride?: string): User {
  const email = fbUser.email ?? "";
  const fallbackName =
    nameOverride?.trim() ||
    fbUser.displayName?.trim() ||
    (email.includes("@") ? email.split("@")[0] : "User") ||
    "User";
  const now = new Date().toISOString();

  return {
    id: fbUser.uid,
    name: fallbackName,
    email,
    photoUrl: fbUser.photoURL ?? null,
    createdAt: fbUser.metadata.creationTime ?? now,
    updatedAt: now,
  };
}

function requireFirebaseAuth() {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      "Firebase belum dikonfigurasi. Lengkapi variabel VITE_FIREBASE_* di frontend/.env.",
    );
  }
  return auth;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const manualSyncRef = useRef(false);

  const clearSession = useCallback(() => {
    setTokenProvider(null);
    setFirebaseUser(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    setUnauthorizedHandler(() => {
      void signOut(auth).catch(() => undefined);
    });

    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      if (!fbUser) {
        clearSession();
        setLoading(false);
        return;
      }

      setTokenProvider(() => fbUser.getIdToken());
      setFirebaseUser(fbUser);

      // Saat login/register aktif sedang berjalan, biarkan syncWithBackend yang mengatur profil
      // agar tidak terjadi request ganda sebelum displayName diperbarui.
      if (manualSyncRef.current) {
        return;
      }

      try {
        const synced = await authApi.me();
        setUser(synced);
      } catch {
        setUser(fallbackUserFromFirebase(fbUser));
      } finally {
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      setUnauthorizedHandler(null);
    };
  }, [clearSession]);

  const syncWithBackend = useCallback(async (fbUser: FirebaseUser, name?: string) => {
    setTokenProvider(() => fbUser.getIdToken(true));
    setFirebaseUser(fbUser);
    try {
      const synced = await authApi.syncProfile(name);
      setUser(synced);
      return synced;
    } catch {
      const fallback = fallbackUserFromFirebase(fbUser, name);
      setUser(fallback);
      return fallback;
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const auth = requireFirebaseAuth();
      manualSyncRef.current = true;
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        return await syncWithBackend(cred.user);
      } finally {
        manualSyncRef.current = false;
      }
    },
    [syncWithBackend],
  );

  const loginWithGoogle = useCallback(async () => {
    const auth = requireFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    manualSyncRef.current = true;
    try {
      const cred = await signInWithPopup(auth, provider);
      return await syncWithBackend(cred.user);
    } finally {
      manualSyncRef.current = false;
    }
  }, [syncWithBackend]);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const auth = requireFirebaseAuth();
      const cleanName = name.trim();
      manualSyncRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (cleanName) {
          await updateFirebaseProfile(cred.user, { displayName: cleanName });
        }
        return await syncWithBackend(cred.user, cleanName);
      } finally {
        manualSyncRef.current = false;
      }
    },
    [syncWithBackend],
  );

  const resetPassword = useCallback(async (email: string) => {
    const auth = requireFirebaseAuth();
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  }, []);

  const updateProfile = useCallback(async (name: string) => {
    const auth = requireFirebaseAuth();
    const cleanName = name.trim();
    if (auth.currentUser) {
      await updateFirebaseProfile(auth.currentUser, { displayName: cleanName });
    }
    const updated = await authApi.updateMe(cleanName);
    setUser(updated);
    return updated;
  }, []);

  const logout = useCallback(async () => {
    const auth = getFirebaseAuth();
    try {
      if (auth?.currentUser) {
        await authApi.logout().catch(() => undefined);
        await signOut(auth);
      }
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      firebaseUser,
      loading,
      isAuthenticated: !!firebaseUser && !!user,
      isConfigured: isFirebaseConfigured,
      login,
      loginWithGoogle,
      register,
      resetPassword,
      updateProfile,
      logout,
    }),
    [
      user,
      firebaseUser,
      loading,
      login,
      loginWithGoogle,
      register,
      resetPassword,
      updateProfile,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
