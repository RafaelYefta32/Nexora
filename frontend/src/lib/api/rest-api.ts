import type {
  ActivityEntry,
  Folder,
  ID,
  Note,
  NoteInput,
  NoteQuery,
  RelationType,
  Tag,
  User,
} from "../types";
import { request } from "./client";

interface BackendUser {
  id: string;
  name: string;
  email: string;
  photo_url?: string | null;
  created_at: string;
  updated_at: string;
}

interface BackendNoteRelation {
  id: string;
  type: RelationType;
}

interface BackendNote {
  id: string;
  user_id: string;
  folder_id: string | null;
  tag_ids: string[] | null;
  note_relations: BackendNoteRelation[] | null;
  title: string;
  content: string;
  summary: string | null;
  favorite: boolean;
  deleted: boolean;
  deleted_at: string | null;
  reading_minutes: number;
  progress: number;
  created_at: string;
  updated_at: string;
}

interface BackendFolder {
  id: string;
  user_id: string;
  parent_id: string | null;
  name: string;
  color: string;
  created_at: string;
  updated_at: string;
}

interface BackendTag {
  id: string;
  user_id: string;
  name: string;
  color: string;
  created_at: string;
  updated_at: string;
}

interface BackendActivity {
  id: string;
  user_id: string;
  kind: ActivityEntry["kind"];
  note_id: string | null;
  note_title: string;
  at: string;
}

function mapUser(u: BackendUser): User {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    photoUrl: u.photo_url ?? null,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

function mapNote(n: BackendNote): Note {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    summary: n.summary ?? "",
    folderId: n.folder_id ?? null,
    tagIds: n.tag_ids ?? [],
    favorite: n.favorite,
    deleted: n.deleted,
    deletedAt: n.deleted_at ?? null,
    createdAt: n.created_at,
    updatedAt: n.updated_at,
    readingMinutes: n.reading_minutes,
    progress: n.progress,
    relations: (n.note_relations ?? []).map((r) => ({
      targetId: r.id,
      type: r.type,
    })),
  };
}

function mapFolder(f: BackendFolder): Folder {
  return {
    id: f.id,
    name: f.name,
    parentId: f.parent_id ?? null,
    color: f.color,
    createdAt: f.created_at,
  };
}

function mapTag(t: BackendTag): Tag {
  return {
    id: t.id,
    name: t.name,
    color: t.color,
  };
}

function mapActivity(a: BackendActivity): ActivityEntry {
  return {
    id: a.id,
    kind: a.kind,
    noteId: a.note_id ?? null,
    noteTitle: a.note_title,
    at: a.at,
  };
}

function mapRelationsToBackend(relations: Note["relations"]): BackendNoteRelation[] {
  return relations.map((r) => ({
    id: r.targetId,
    type: r.type,
  }));
}

export const authApi = {
  syncProfile: async (name?: string): Promise<User> => {
    const res = await request<{ user: BackendUser }>("/auth/sync", {
      method: "POST",
      body: JSON.stringify(name ? { name } : {}),
    });
    return mapUser(res.user);
  },

  me: async (): Promise<User> => {
    const res = await request<{ user: BackendUser }>("/auth/me");
    return mapUser(res.user);
  },

  updateMe: async (name: string): Promise<User> => {
    const res = await request<{ user: BackendUser }>("/auth/me", {
      method: "PUT",
      body: JSON.stringify({ name }),
    });
    return mapUser(res.user);
  },

  logout: async (): Promise<void> => {
    await request("/auth/logout", { method: "POST" });
  },
};

export const restApi = {
  /* notes */
  listNotes: async (query: NoteQuery = {}): Promise<Note[]> => {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set("search", query.search.trim());
    if (query.folderId) params.set("folder", query.folderId);
    if (query.tagIds?.length) query.tagIds.forEach((id) => params.append("tag", id));
    if (query.favoritesOnly) params.set("favorites_only", "true");
    if (query.sort) params.set("sort", query.sort);

    const qs = params.toString();
    const path = query.deleted
      ? `/deleted-notes${qs ? `?${qs}` : ""}`
      : `/notes${qs ? `?${qs}` : ""}`;
    const res = await request<{ notes: BackendNote[] }>(path);
    return (res.notes ?? []).map(mapNote);
  },

  getNote: async (id: ID): Promise<Note> => {
    const res = await request<{ note: BackendNote }>(`/notes/${encodeURIComponent(id)}`);
    return mapNote(res.note);
  },

  createNote: async (input: NoteInput): Promise<Note> => {
    const res = await request<{ note: BackendNote }>("/notes", {
      method: "POST",
      body: JSON.stringify({
        title: input.title,
        content: input.content,
        folder_id: input.folderId,
        tag_ids: input.tagIds,
        favorite: !!input.favorite,
        progress: input.progress ?? 0,
        note_relations: mapRelationsToBackend(input.relations),
      }),
    });
    return mapNote(res.note);
  },

  updateNote: async (id: ID, patch: Partial<NoteInput> & { progress?: number }): Promise<Note> => {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload["title"] = patch.title;
    if (patch.content !== undefined) payload["content"] = patch.content;
    if ("folderId" in patch) payload["folder_id"] = patch.folderId ?? null;
    if (patch.tagIds !== undefined) payload["tag_ids"] = patch.tagIds;
    if (patch.favorite !== undefined) payload["favorite"] = patch.favorite;
    if (patch.progress !== undefined) payload["progress"] = patch.progress;
    if (patch.relations !== undefined)
      payload["note_relations"] = mapRelationsToBackend(patch.relations);

    const res = await request<{ note: BackendNote }>(`/notes/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return mapNote(res.note);
  },

  toggleFavorite: async (id: ID): Promise<Note> => {
    const res = await request<{ note: BackendNote }>(`/notes/${encodeURIComponent(id)}/fav`, {
      method: "PATCH",
    });
    return mapNote(res.note);
  },

  trashNote: async (id: ID): Promise<Note> => {
    const res = await request<{ note: BackendNote }>(`/notes/${encodeURIComponent(id)}/trash`, {
      method: "PATCH",
      body: JSON.stringify({ deleted: true }),
    });
    return mapNote(res.note);
  },

  restoreNote: async (id: ID): Promise<Note> => {
    const res = await request<{ note: BackendNote }>(`/notes/${encodeURIComponent(id)}/trash`, {
      method: "PATCH",
      body: JSON.stringify({ deleted: false }),
    });
    return mapNote(res.note);
  },

  purgeNote: async (id: ID): Promise<{ id: ID }> => {
    await request(`/notes/${encodeURIComponent(id)}/delete`, {
      method: "DELETE",
    });
    return { id };
  },

  emptyTrash: async (): Promise<{ removed: string[] }> => {
    await request("/deleted-notes", { method: "DELETE" });
    return { removed: [] };
  },

  /* relations */
  addRelation: async (id: ID, targetId: ID, type: RelationType): Promise<Note> => {
    const res = await request<{ note: BackendNote }>(`/notes/${encodeURIComponent(id)}/relations`, {
      method: "POST",
      body: JSON.stringify({ target_id: targetId, type }),
    });
    return mapNote(res.note);
  },

  removeRelation: async (id: ID, targetId: ID): Promise<Note> => {
    const res = await request<{ note: BackendNote }>(
      `/notes/${encodeURIComponent(id)}/relations/${encodeURIComponent(targetId)}`,
      { method: "DELETE" },
    );
    return mapNote(res.note);
  },

  /* folders */
  listFolders: async (): Promise<Folder[]> => {
    const res = await request<{ folders: BackendFolder[] }>("/folders");
    return (res.folders ?? []).map(mapFolder);
  },

  createFolder: async (name: string, parentId: ID | null, color = "#6f8f7d"): Promise<Folder> => {
    const res = await request<{ folder: BackendFolder }>("/folders", {
      method: "POST",
      body: JSON.stringify({ name, parent_id: parentId, color }),
    });
    return mapFolder(res.folder);
  },

  updateFolder: async (
    id: ID,
    patch: Partial<Pick<Folder, "name" | "parentId" | "color">>,
  ): Promise<Folder> => {
    const payload: Record<string, unknown> = {};
    if (patch.name !== undefined) payload["name"] = patch.name;
    if ("parentId" in patch) payload["parent_id"] = patch.parentId ?? null;
    if (patch.color !== undefined) payload["color"] = patch.color;

    const res = await request<{ folder: BackendFolder }>(`/folders/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return mapFolder(res.folder);
  },

  deleteFolder: async (id: ID): Promise<{ id: ID }> => {
    await request(`/folders/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return { id };
  },

  /* tags */
  listTags: async (): Promise<Tag[]> => {
    const res = await request<{ tags: BackendTag[] }>("/tags");
    return (res.tags ?? []).map(mapTag);
  },

  createTag: async (name: string, color = "#8a8a8a"): Promise<Tag> => {
    const res = await request<{ tag: BackendTag }>("/tags", {
      method: "POST",
      body: JSON.stringify({ name, color }),
    });
    return mapTag(res.tag);
  },

  updateTag: async (id: ID, patch: Partial<Pick<Tag, "name" | "color">>): Promise<Tag> => {
    const payload: Record<string, unknown> = {};
    if (patch.name !== undefined) payload["name"] = patch.name;
    if (patch.color !== undefined) payload["color"] = patch.color;

    const res = await request<{ tag: BackendTag }>(`/tags/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return mapTag(res.tag);
  },

  deleteTag: async (id: ID): Promise<{ id: ID }> => {
    await request(`/tags/${encodeURIComponent(id)}/delete`, {
      method: "DELETE",
    });
    return { id };
  },

  /* misc */
  listActivity: async (): Promise<ActivityEntry[]> => {
    const res = await request<{ activities: BackendActivity[] }>("/activity");
    return (res.activities ?? []).map(mapActivity);
  },
};

export type RestApi = typeof restApi;
