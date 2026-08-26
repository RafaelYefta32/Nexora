import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import type {
  ActivityEntry,
  Folder,
  ID,
  Note,
  NoteInput,
  RelationType,
  Tag,
} from "./types";

interface KnowledgeContextValue {
  notes: Note[];
  folders: Folder[];
  tags: Tag[];
  activity: ActivityEntry[];
  loading: boolean;
  activeNotes: Note[];
  trashedNotes: Note[];
  favorites: Note[];
  getNote: (id: ID) => Note | undefined;
  getFolder: (id: ID | null) => Folder | undefined;
  getTags: (ids: ID[]) => Tag[];
  folderPath: (id: ID | null) => Folder[];
  childFolders: (id: ID | null) => Folder[];
  noteCountForFolder: (id: ID) => number;
  noteCountForTag: (id: ID) => number;
  createNote: (input: NoteInput) => Promise<Note>;
  updateNote: (id: ID, patch: Partial<NoteInput>) => Promise<Note>;
  toggleFavorite: (id: ID) => Promise<void>;
  trashNote: (id: ID) => Promise<void>;
  restoreNote: (id: ID) => Promise<void>;
  purgeNote: (id: ID) => Promise<void>;
  emptyTrash: () => Promise<void>;
  addRelation: (id: ID, targetId: ID, type: RelationType) => Promise<void>;
  removeRelation: (id: ID, targetId: ID) => Promise<void>;
  createFolder: (name: string, parentId: ID | null) => Promise<void>;
  renameFolder: (id: ID, name: string) => Promise<void>;
  deleteFolder: (id: ID) => Promise<void>;
  createTag: (name: string, color?: string) => Promise<void>;
  updateTag: (id: ID, patch: { name?: string; color?: string }) => Promise<void>;
  deleteTag: (id: ID) => Promise<void>;
}

const KnowledgeContext = createContext<KnowledgeContextValue | null>(null);

export function KnowledgeProvider({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [all, trash, f, t, a] = await Promise.all([
      api.listNotes({}),
      api.listNotes({ deleted: true }),
      api.listFolders(),
      api.listTags(),
      api.listActivity(),
    ]);
    setNotes([...all, ...trash]);
    setFolders(f);
    setTags(t);
    setActivity(a);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<KnowledgeContextValue>(() => {
    const activeNotes = notes.filter((n) => !n.deleted);
    const trashedNotes = notes.filter((n) => n.deleted);

    const wrap = async <T,>(fn: () => Promise<T>): Promise<T> => {
      const res = await fn();
      await refresh();
      return res;
    };

    const folderPath = (id: ID | null): Folder[] => {
      const out: Folder[] = [];
      let current = folders.find((f) => f.id === id);
      while (current) {
        out.unshift(current);
        const parentId: ID | null = current.parentId;
        current = parentId ? folders.find((f) => f.id === parentId) : undefined;
      }
      return out;
    };

    const descendants = (id: ID): ID[] => {
      const out = [id];
      const walk = (parent: ID) =>
        folders
          .filter((f) => f.parentId === parent)
          .forEach((f) => {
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
      activeNotes,
      trashedNotes,
      favorites: activeNotes.filter((n) => n.favorite),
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
      createNote: (input) => wrap(() => api.createNote(input)),
      updateNote: (id, patch) => wrap(() => api.updateNote(id, patch)),
      toggleFavorite: async (id) => void (await wrap(() => api.toggleFavorite(id))),
      trashNote: async (id) => void (await wrap(() => api.trashNote(id))),
      restoreNote: async (id) => void (await wrap(() => api.restoreNote(id))),
      purgeNote: async (id) => void (await wrap(() => api.purgeNote(id))),
      emptyTrash: async () => void (await wrap(() => api.emptyTrash())),
      addRelation: async (id, targetId, type) =>
        void (await wrap(() => api.addRelation(id, targetId, type))),
      removeRelation: async (id, targetId) =>
        void (await wrap(() => api.removeRelation(id, targetId))),
      createFolder: async (name, parentId) => void (await wrap(() => api.createFolder(name, parentId))),
      renameFolder: async (id, name) => void (await wrap(() => api.updateFolder(id, { name }))),
      deleteFolder: async (id) => void (await wrap(() => api.deleteFolder(id))),
      createTag: async (name, color) => void (await wrap(() => api.createTag(name, color))),
      updateTag: async (id, patch) => void (await wrap(() => api.updateTag(id, patch))),
      deleteTag: async (id) => void (await wrap(() => api.deleteTag(id))),
    };
  }, [notes, folders, tags, activity, loading, refresh]);

  return <KnowledgeContext.Provider value={value}>{children}</KnowledgeContext.Provider>;
}

export function useKnowledge() {
  const ctx = useContext(KnowledgeContext);
  if (!ctx) throw new Error("useKnowledge must be used inside KnowledgeProvider");
  return ctx;
}
