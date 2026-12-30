import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface EditorPreferences {
  autosaveDrafts: boolean;
  livePreview: boolean;
  confirmBeforeDelete: boolean;
}

interface PreferencesContextValue extends EditorPreferences {
  setPreference: <K extends keyof EditorPreferences>(key: K, value: EditorPreferences[K]) => void;
}

const STORAGE_KEY = "nexora-editor-preferences";

const DEFAULT_PREFERENCES: EditorPreferences = {
  autosaveDrafts: true,
  livePreview: false,
  confirmBeforeDelete: true,
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<EditorPreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<EditorPreferences>;
      setPrefs({
        autosaveDrafts:
          typeof parsed.autosaveDrafts === "boolean"
            ? parsed.autosaveDrafts
            : DEFAULT_PREFERENCES.autosaveDrafts,
        livePreview:
          typeof parsed.livePreview === "boolean"
            ? parsed.livePreview
            : DEFAULT_PREFERENCES.livePreview,
        confirmBeforeDelete:
          typeof parsed.confirmBeforeDelete === "boolean"
            ? parsed.confirmBeforeDelete
            : DEFAULT_PREFERENCES.confirmBeforeDelete,
      });
    } catch {
      // ignore corrupted storage
    }
  }, []);

  const setPreference = useCallback(
    <K extends keyof EditorPreferences>(key: K, value: EditorPreferences[K]) => {
      setPrefs((prev) => {
        const next = { ...prev, [key]: value };
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      ...prefs,
      setPreference,
    }),
    [prefs, setPreference],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}
