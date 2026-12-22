export type ID = string;

export type RelationType = "related" | "prerequisite" | "extends" | "reference";

export interface User {
  id: ID;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  message?: string;
}

export interface NoteRelation {
  targetId: ID;
  type: RelationType;
}

export interface Note {
  id: ID;
  title: string;
  content: string;
  summary: string;
  folderId: ID | null;
  tagIds: ID[];
  favorite: boolean;
  deleted: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  readingMinutes: number;
  progress: number; // 0-100 "continue learning" progress
  relations: NoteRelation[];
}

export interface Folder {
  id: ID;
  name: string;
  parentId: ID | null;
  color: string;
  createdAt: string;
}

export interface Tag {
  id: ID;
  name: string;
  color: string;
}

export interface ActivityEntry {
  id: ID;
  kind: "created" | "updated" | "deleted" | "restored" | "favorited" | "linked";
  noteTitle: string;
  noteId: ID | null;
  at: string;
}

export interface NoteInput {
  title: string;
  content: string;
  folderId: ID | null;
  tagIds: ID[];
  relations: NoteRelation[];
  favorite?: boolean;
}

export type ViewMode = "grid" | "list";
export type SortKey = "updated" | "created" | "title" | "reading";

export interface NoteQuery {
  search?: string;
  folderId?: ID | null;
  tagIds?: ID[];
  favoritesOnly?: boolean;
  deleted?: boolean;
  sort?: SortKey;
}

export const RELATION_LABELS: Record<RelationType, string> = {
  related: "Related to",
  prerequisite: "Prerequisite",
  extends: "Extends",
  reference: "Reference",
};
