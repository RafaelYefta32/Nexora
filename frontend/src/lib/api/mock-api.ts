import { mockActivity, mockFolders, mockNotes, mockTags } from "../mock-data";
import type { ActivityEntry, Folder, ID, Note, NoteInput, NoteQuery, Tag } from "../types";
import { ApiError, delay } from "./client";

/* ---------------------------------- state --------------------------------- */

let notes: Note[] = mockNotes.map((n) => ({ ...n }));
let folders: Folder[] = mockFolders.map((f) => ({ ...f }));
let tags: Tag[] = mockTags.map((t) => ({ ...t }));
let activity: ActivityEntry[] = mockActivity.map((a) => ({ ...a }));

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
const nowIso = () => new Date().toISOString();

function log(kind: ActivityEntry["kind"], note: Pick<Note, "id" | "title">) {
  activity = [
    { id: uid("a"), kind, noteId: note.id, noteTitle: note.title, at: nowIso() },
    ...activity,
  ].slice(0, 40);
}

function summarize(content: string): string {
  const plain = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*`_|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.slice(0, 180);
}

function readingMinutes(content: string) {
  return Math.max(1, Math.round(content.split(/\s+/).filter(Boolean).length / 90));
}

function mustFind(id: ID): Note {
  const note = notes.find((n) => n.id === id);
  if (!note) throw new ApiError("not_found", `Note ${id} not found`, 404);
  return note;
}

/* --------------------------------- queries -------------------------------- */

function descendantFolderIds(rootId: ID): ID[] {
  const out = [rootId];
  const walk = (parent: ID) => {
    for (const f of folders.filter((x) => x.parentId === parent)) {
      out.push(f.id);
      walk(f.id);
    }
  };
  walk(rootId);
  return out;
}

function applyQuery(list: Note[], q: NoteQuery): Note[] {
  let out = list.filter((n) => n.deleted === !!q.deleted);

  if (q.favoritesOnly) out = out.filter((n) => n.favorite);

  if (q.folderId) {
    const ids = new Set(descendantFolderIds(q.folderId));
    out = out.filter((n) => (n.folderId ? ids.has(n.folderId) : false));
  }

  if (q.tagIds?.length) out = out.filter((n) => q.tagIds!.every((t) => n.tagIds.includes(t)));

  if (q.search?.trim()) {
    const term = q.search.trim().toLowerCase();
    out = out.filter(
      (n) =>
        n.title.toLowerCase().includes(term) ||
        n.summary.toLowerCase().includes(term) ||
        n.content.toLowerCase().includes(term) ||
        n.tagIds.some((t) => tags.find((x) => x.id === t)?.name.includes(term)),
    );
  }

  const sort = q.sort ?? "updated";
  const sorted = [...out].sort((a, b) => {
    switch (sort) {
      case "title":
        return a.title.localeCompare(b.title);
      case "created":
        return +new Date(b.createdAt) - +new Date(a.createdAt);
      case "reading":
        return b.readingMinutes - a.readingMinutes;
      default:
        return +new Date(b.updatedAt) - +new Date(a.updatedAt);
    }
  });
  return sorted.map((n) => ({ ...n }));
}

/* ----------------------------------- api ---------------------------------- */

export const mockApi = {
  /* notes */
  listNotes: (query: NoteQuery = {}) => delay(applyQuery(notes, query)),

  getNote: (id: ID) => delay({ ...mustFind(id) }),

  createNote: (input: NoteInput) => {
    const note: Note = {
      id: uid("n"),
      title: input.title.trim(),
      content: input.content,
      summary: summarize(input.content),
      folderId: input.folderId,
      tagIds: input.tagIds,
      favorite: !!input.favorite,
      deleted: false,
      deletedAt: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      readingMinutes: readingMinutes(input.content),
      progress: 0,
      relations: input.relations,
    };
    notes = [note, ...notes];
    log("created", note);
    return delay({ ...note });
  },

  updateNote: (id: ID, patch: Partial<NoteInput> & { progress?: number }) => {
    const note = mustFind(id);
    Object.assign(note, {
      ...patch,
      title: patch.title !== undefined ? patch.title.trim() : note.title,
      summary: patch.content !== undefined ? summarize(patch.content) : note.summary,
      readingMinutes:
        patch.content !== undefined ? readingMinutes(patch.content) : note.readingMinutes,
      updatedAt: nowIso(),
    });
    log("updated", note);
    return delay({ ...note });
  },

  toggleFavorite: (id: ID) => {
    const note = mustFind(id);
    note.favorite = !note.favorite;
    note.updatedAt = nowIso();
    if (note.favorite) log("favorited", note);
    return delay({ ...note });
  },

  trashNote: (id: ID) => {
    const note = mustFind(id);
    note.deleted = true;
    note.deletedAt = nowIso();
    log("deleted", note);
    return delay({ ...note });
  },

  restoreNote: (id: ID) => {
    const note = mustFind(id);
    note.deleted = false;
    note.deletedAt = null;
    log("restored", note);
    return delay({ ...note });
  },

  purgeNote: (id: ID) => {
    const note = mustFind(id);
    notes = notes.filter((n) => n.id !== id);
    notes.forEach((n) => {
      n.relations = n.relations.filter((r) => r.targetId !== id);
    });
    return delay({ id: note.id });
  },

  emptyTrash: () => {
    const removed = notes.filter((n) => n.deleted).map((n) => n.id);
    notes = notes.filter((n) => !n.deleted);
    notes.forEach((n) => {
      n.relations = n.relations.filter((r) => !removed.includes(r.targetId));
    });
    return delay({ removed });
  },

  /* relations */
  addRelation: (id: ID, targetId: ID, type: Note["relations"][number]["type"]) => {
    const note = mustFind(id);
    if (id === targetId) throw new ApiError("invalid", "A note cannot relate to itself", 422);
    if (!note.relations.some((r) => r.targetId === targetId)) {
      note.relations = [...note.relations, { targetId, type }];
      note.updatedAt = nowIso();
      log("linked", note);
    }
    return delay({ ...note });
  },

  removeRelation: (id: ID, targetId: ID) => {
    const note = mustFind(id);
    note.relations = note.relations.filter((r) => r.targetId !== targetId);
    note.updatedAt = nowIso();
    return delay({ ...note });
  },

  /* folders */
  listFolders: () => delay(folders.map((f) => ({ ...f }))),

  createFolder: (name: string, parentId: ID | null, color = "#6f8f7d") => {
    const folder: Folder = {
      id: uid("f"),
      name: name.trim(),
      parentId,
      color,
      createdAt: nowIso(),
    };
    folders = [...folders, folder];
    return delay({ ...folder });
  },

  updateFolder: (id: ID, patch: Partial<Pick<Folder, "name" | "parentId" | "color">>) => {
    const folder = folders.find((f) => f.id === id);
    if (!folder) throw new ApiError("not_found", "Folder not found", 404);
    if (patch.parentId && descendantFolderIds(id).includes(patch.parentId)) {
      throw new ApiError("invalid", "A folder cannot be moved inside itself", 422);
    }
    Object.assign(folder, patch);
    return delay({ ...folder });
  },

  deleteFolder: (id: ID) => {
    const ids = new Set(descendantFolderIds(id));
    folders = folders.filter((f) => !ids.has(f.id));
    notes.forEach((n) => {
      if (n.folderId && ids.has(n.folderId)) n.folderId = null;
    });
    return delay({ id });
  },

  /* tags */
  listTags: () => delay(tags.map((t) => ({ ...t }))),

  createTag: (name: string, color = "#8a8a8a") => {
    const clean = name.trim().toLowerCase().replace(/\s+/g, "-");
    if (tags.some((t) => t.name === clean))
      throw new ApiError("conflict", "Tag already exists", 409);
    const tag: Tag = { id: uid("t"), name: clean, color };
    tags = [...tags, tag];
    return delay({ ...tag });
  },

  updateTag: (id: ID, patch: Partial<Pick<Tag, "name" | "color">>) => {
    const tag = tags.find((t) => t.id === id);
    if (!tag) throw new ApiError("not_found", "Tag not found", 404);
    Object.assign(tag, patch.name ? { ...patch, name: patch.name.trim().toLowerCase() } : patch);
    return delay({ ...tag });
  },

  deleteTag: (id: ID) => {
    tags = tags.filter((t) => t.id !== id);
    notes.forEach((n) => {
      n.tagIds = n.tagIds.filter((t) => t !== id);
    });
    return delay({ id });
  },

  /* misc */
  listActivity: () => delay(activity.map((a) => ({ ...a }))),
};

export type MockApi = typeof mockApi;
