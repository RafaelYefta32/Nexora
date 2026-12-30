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
import { toast } from "sonner";
import { api, ApiError } from "./api";
import { useAuth } from "./auth";
import type { ActivityEntry, Folder, ID, Note, NoteInput, RelationType, Tag } from "./types";

interface KnowledgeContextValue {
  notes: Note[];
  folders: Folder[];
  tags: Tag[];
  activity: ActivityEntry[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  activeNotes: Note[];
  trashedNotes: Note[];
  favorites: Note[];
  refresh: (options?: { silent?: boolean }) => Promise<void>;
  getNote: (id: ID) => Note | undefined;
  getFolder: (id: ID | null) => Folder | undefined;
  getTags: (ids: ID[]) => Tag[];
  folderPath: (id: ID | null) => Folder[];
  childFolders: (id: ID | null) => Folder[];
  noteCountForFolder: (id: ID) => number;
  noteCountForTag: (id: ID) => number;
  createNote: (input: NoteInput) => Promise<Note>;
  updateNote: (id: ID, patch: Partial<NoteInput> & { progress?: number }) => Promise<Note>;
  toggleFavorite: (id: ID) => Promise<void>;
  trashNote: (id: ID) => Promise<void>;
  restoreNote: (id: ID) => Promise<void>;
  purgeNote: (id: ID) => Promise<void>;
  emptyTrash: () => Promise<void>;
  addRelation: (id: ID, targetId: ID, type: RelationType) => Promise<void>;
  removeRelation: (id: ID, targetId: ID) => Promise<void>;
  createFolder: (name: string, parentId: ID | null, color?: string) => Promise<void>;
  updateFolder: (
    id: ID,
    patch: Partial<Pick<Folder, "name" | "parentId" | "color">>,
  ) => Promise<void>;
  renameFolder: (id: ID, name: string) => Promise<void>;
  deleteFolder: (id: ID) => Promise<void>;
  createTag: (name: string, color?: string) => Promise<void>;
  updateTag: (id: ID, patch: { name?: string; color?: string }) => Promise<void>;
  deleteTag: (id: ID) => Promise<void>;
}

const KnowledgeContext = createContext<KnowledgeContextValue | null>(null);

export function KnowledgeProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  const refresh = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!isAuthenticated || !user) {
        loadedUserIdRef.current = null;
        setNotes([]);
        setFolders([]);
        setTags([]);
        setActivity([]);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const isInitialForUser = loadedUserIdRef.current !== user.id;
      const showBlockingLoader = isInitialForUser && !options?.silent;

      if (showBlockingLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      try {
        const [all, trash, f, t, a] = await Promise.all([
          api.listNotes({}),
          api.listNotes({ deleted: true }),
          api.listFolders(),
          api.listTags(),
          api.listActivity(),
        ]);
        loadedUserIdRef.current = user.id;
        setNotes([...all, ...trash]);
        setFolders(f);
        setTags(t);
        setActivity(a);
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : "Gagal memuat data workspace.";
        setError(msg);
        if (!options?.silent && !(err instanceof ApiError && err.status === 401)) {
          toast.error(msg);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAuthenticated, user],
  );

  useEffect(() => {
    if (!isAuthenticated || !user) {
      loadedUserIdRef.current = null;
      setNotes([]);
      setFolders([]);
      setTags([]);
      setActivity([]);
      setError(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    void refresh();
  }, [isAuthenticated, user, refresh]);

  const value = useMemo<KnowledgeContextValue>(() => {
    const activeNotes = notes.filter((n) => !n.deleted);
    const trashedNotes = notes.filter((n) => n.deleted);

    const upsertNote = (updated: Note) => {
      setNotes((prev) => {
        const idx = prev.findIndex((n) => n.id === updated.id);
        if (idx === -1) return [updated, ...prev];
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
    };

    const syncActivitySilently = () => {
      void api
        .listActivity()
        .then((a) => setActivity(a))
        .catch(() => undefined);
    };

    const folderPath = (id: ID | null): Folder[] => {
      const out: Folder[] = [];
      let current = folders.find((f) => f.id === id);
      const seen = new Set<ID>();
      while (current && !seen.has(current.id)) {
        seen.add(current.id);
        out.unshift(current);
        const parentId: ID | null = current.parentId;
        current = parentId ? folders.find((f) => f.id === parentId) : undefined;
      }
      return out;
    };

    const descendants = (id: ID): ID[] => {
      const out = [id];
      const seen = new Set<ID>([id]);
      const walk = (parent: ID) =>
        folders
          .filter((f) => f.parentId === parent)
          .forEach((f) => {
            if (seen.has(f.id)) return;
            seen.add(f.id);
            out.push(f.id);
            walk(f.id);
          });
      walk(id);
      return out;
    };

    return {
      notes,
      folders,
      tags,
      activity,
      loading,
      refreshing,
      error,
      activeNotes,
      trashedNotes,
      favorites: activeNotes.filter((n) => n.favorite),
      refresh,
      getNote: (id) => notes.find((n) => n.id === id),
      getFolder: (id) => (id ? folders.find((f) => f.id === id) : undefined),
      getTags: (ids) => tags.filter((t) => ids.includes(t.id)),
      folderPath,
      childFolders: (id) => folders.filter((f) => f.parentId === id),
      noteCountForFolder: (id) => {
        const ids = new Set(descendants(id));
        return activeNotes.filter((n) => n.folderId && ids.has(n.folderId)).length;
      },
      noteCountForTag: (id) => activeNotes.filter((n) => n.tagIds.includes(id)).length,

      createNote: async (input) => {
        const created = await api.createNote(input);
        upsertNote(created);
        syncActivitySilently();
        return created;
      },

      updateNote: async (id, patch) => {
        const updated = await api.updateNote(id, patch);
        upsertNote(updated);
        syncActivitySilently();
        return updated;
      },

      toggleFavorite: async (id) => {
        const updated = await api.toggleFavorite(id);
        upsertNote(updated);
        syncActivitySilently();
      },

      trashNote: async (id) => {
        const updated = await api.trashNote(id);
        upsertNote(updated);
        syncActivitySilently();
      },

      restoreNote: async (id) => {
        const updated = await api.restoreNote(id);
        upsertNote(updated);
        syncActivitySilently();
      },

      purgeNote: async (id) => {
        await api.purgeNote(id);
        setNotes((prev) =>
          prev
            .filter((n) => n.id !== id)
            .map((n) => ({
              ...n,
              relations: n.relations.filter((r) => r.targetId !== id),
            })),
        );
      },

      emptyTrash: async () => {
        await api.emptyTrash();
        setNotes((prev) => {
          const removedIds = new Set(prev.filter((n) => n.deleted).map((n) => n.id));
          return prev
            .filter((n) => !n.deleted)
            .map((n) => ({
              ...n,
              relations: n.relations.filter((r) => !removedIds.has(r.targetId)),
            }));
        });
      },

      addRelation: async (id, targetId, type) => {
        const updated = await api.addRelation(id, targetId, type);
        upsertNote(updated);
        syncActivitySilently();
      },

      removeRelation: async (id, targetId) => {
        const updated = await api.removeRelation(id, targetId);
        upsertNote(updated);
      },

      createFolder: async (name, parentId, color) => {
        const created = await api.createFolder(name, parentId, color);
        setFolders((prev) => [...prev, created]);
      },

      updateFolder: async (id, patch) => {
        const updated = await api.updateFolder(id, patch);
        setFolders((prev) => prev.map((f) => (f.id === id ? updated : f)));
      },

      renameFolder: async (id, name) => {
        const updated = await api.updateFolder(id, { name });
        setFolders((prev) => prev.map((f) => (f.id === id ? updated : f)));
      },

      deleteFolder: async (id) => {
        await api.deleteFolder(id);
        await refresh({ silent: true });
      },

      createTag: async (name, color) => {
        const created = await api.createTag(name, color);
        setTags((prev) => [...prev, created]);
      },

      updateTag: async (id, patch) => {
        const updated = await api.updateTag(id, patch);
        setTags((prev) => prev.map((t) => (t.id === id ? updated : t)));
      },

      deleteTag: async (id) => {
        await api.deleteTag(id);
        setTags((prev) => prev.filter((t) => t.id !== id));
        setNotes((prev) =>
          prev.map((n) => ({
            ...n,
            tagIds: n.tagIds.filter((tid) => tid !== id),
          })),
        );
      },
    };
  }, [notes, folders, tags, activity, loading, refreshing, error, refresh]);

  return <KnowledgeContext.Provider value={value}>{children}</KnowledgeContext.Provider>;
}

export function useKnowledge() {
  const ctx = useContext(KnowledgeContext);
  if (!ctx) throw new Error("useKnowledge must be used inside KnowledgeProvider");
  return ctx;
}
