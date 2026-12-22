import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from "react";
import {
	createUserWithEmailAndPassword,
	onAuthStateChanged,
	signInWithEmailAndPassword,
	signOut,
	updateProfile as updateFirebaseProfile,
} from "firebase/auth";
import { authApi } from "./api";
import { setUnauthorizedHandler } from "./api/client";
import { getFirebaseAuth } from "./firebase";
import type { User } from "./types";

interface AuthContextValue {
	user: User | null;
	token: string | null;
	loading: boolean;
	isAuthenticated: boolean;
	login: (email: string, password: string) => Promise<User>;
	register: (name: string, email: string, password: string) => Promise<User>;
	updateProfile: (name: string) => Promise<User>;
	logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<User | null>(null);
	const [token, setToken] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);

	const clearSession = useCallback(() => {
		setToken(null);
		setUser(null);
	}, []);

	useEffect(() => {
		setUnauthorizedHandler(() => {
			try {
				void signOut(getFirebaseAuth())
					.catch(() => undefined)
					.finally(clearSession);
			} catch {
				clearSession();
			}
		});
		return () => setUnauthorizedHandler(null);
	}, [clearSession]);

	useEffect(() => {
		let active = true;
		let unsubscribe = () => {};
		try {
			const auth = getFirebaseAuth();
			unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
				if (!firebaseUser) {
					if (active) {
						clearSession();
						setLoading(false);
					}
					return;
				}

				try {
					const [idToken, profile] = await Promise.all([
						firebaseUser.getIdToken(),
						authApi.me(),
					]);
					if (active) {
						setToken(idToken);
						setUser(profile);
					}
				} catch {
					await signOut(auth).catch(() => undefined);
					if (active) clearSession();
				} finally {
					if (active) setLoading(false);
				}
			});
		} catch {
			if (active) setLoading(false);
		}

		return () => {
			active = false;
			unsubscribe();
		};
	}, [clearSession]);

	const login = useCallback(async (email: string, password: string) => {
		const auth = getFirebaseAuth();
		const credential = await signInWithEmailAndPassword(auth, email, password);
		try {
			const [idToken, profile] = await Promise.all([
				credential.user.getIdToken(),
				authApi.sync(),
			]);
			setToken(idToken);
			setUser(profile);
			return profile;
		} catch (error) {
			await signOut(auth).catch(() => undefined);
			throw error;
		}
	}, []);

	const register = useCallback(async (name: string, email: string, password: string) => {
		const auth = getFirebaseAuth();
		const credential = await createUserWithEmailAndPassword(auth, email, password);
		try {
			await updateFirebaseProfile(credential.user, { displayName: name });
			const [idToken, profile] = await Promise.all([
				credential.user.getIdToken(),
				authApi.sync(name),
			]);
			setToken(idToken);
			setUser(profile);
			return profile;
		} catch (error) {
			await signOut(auth).catch(() => undefined);
			throw error;
		}
	}, []);

	const updateProfile = useCallback(async (name: string) => {
		const updated = await authApi.updateMe(name);
		setUser(updated);
		return updated;
	}, []);

	const logout = useCallback(async () => {
		const auth = getFirebaseAuth();
		try {
			if (auth.currentUser) {
				await authApi.logout();
			}
		} catch {
			// Ignore network errors during logout.
		} finally {
			await signOut(auth).catch(() => undefined);
			clearSession();
		}
	}, [clearSession]);

	const value = useMemo<AuthContextValue>(
		() => ({
			user,
			token,
			loading,
			isAuthenticated: !!user && !!token,
			login,
			register,
			updateProfile,
			logout,
		}),
		[user, token, loading, login, register, updateProfile, logout],
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
	const ctx = useContext(AuthContext);
	if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
	return ctx;
}
