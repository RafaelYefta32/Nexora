import { useNavigate } from "@tanstack/react-router";
import {
  Bold,
  BookOpen,
  Check,
  Code,
  Columns2,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Quote,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePreferences } from "@/lib/preferences";
import { useKnowledge } from "@/lib/store";
import {
  RELATION_LABELS,
  type ID,
  type Note,
  type NoteRelation,
  type RelationType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  note?: Note;
}

interface Errors {
  title?: string;
  content?: string;
}

interface StoredDraft {
  title: string;
  content: string;
  folderId: ID | "none";
  tagIds: ID[];
  relations: NoteRelation[];
  progress: number;
  savedAt: number;
}

const PROGRESS_PRESETS = [0, 25, 50, 75, 100] as const;

const TOOLBAR = [
  { icon: Heading2, label: "Heading", wrap: ["## ", ""] },
  { icon: Bold, label: "Bold", wrap: ["**", "**"] },
  { icon: Italic, label: "Italic", wrap: ["*", "*"] },
  { icon: Code, label: "Code", wrap: ["`", "`"] },
  { icon: List, label: "Bullet list", wrap: ["- ", ""] },
  { icon: ListOrdered, label: "Numbered list", wrap: ["1. ", ""] },
  { icon: Quote, label: "Quote", wrap: ["> ", ""] },
] as const;

export function NoteEditor({ note }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { autosaveDrafts, livePreview, setPreference } = usePreferences();
  const {
    folders,
    tags,
    createNote,
    updateNote,
    addRelation,
    removeRelation,
    activeNotes,
    getNote,
  } = useKnowledge();

  const draftKey = `nexora-draft:${user?.id ?? "anon"}:${note?.id ?? "new"}`;

  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [folderId, setFolderId] = useState<ID | "none">(note?.folderId ?? "none");
  const [tagIds, setTagIds] = useState<ID[]>(note?.tagIds ?? []);
  const [relations, setRelations] = useState<NoteRelation[]>(note?.relations ?? []);
  const [progress, setProgress] = useState<number>(note?.progress ?? 0);
  const [relTarget, setRelTarget] = useState<ID | "">("");
  const [relType, setRelType] = useState<RelationType>("related");
  const [errors, setErrors] = useState<Errors>({});
  const [tab, setTab] = useState("write");
  const [saving, setSaving] = useState(false);
  const [relBusy, setRelBusy] = useState(false);
  const [autosave, setAutosave] = useState<"idle" | "saving" | "saved">("idle");
  const [recoverableDraft, setRecoverableDraft] = useState<StoredDraft | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dirty = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredDraft;
      if (!parsed || typeof parsed !== "object") return;

      if (note) {
        const noteTime = +new Date(note.updatedAt);
        const differs =
          parsed.title !== note.title ||
          parsed.content !== note.content ||
          (parsed.folderId === "none" ? null : parsed.folderId) !== note.folderId ||
          parsed.progress !== note.progress;
        if (differs && (!noteTime || parsed.savedAt > noteTime)) {
          setRecoverableDraft(parsed);
        }
      } else if (parsed.title?.trim() || parsed.content?.trim()) {
        setRecoverableDraft(parsed);
      }
    } catch {
      // ignore corrupted draft
    }
  }, [draftKey, note]);

  useEffect(() => {
    if (!autosaveDrafts || !dirty.current) return;
    setAutosave("saving");
    const t = setTimeout(() => {
      try {
        const draft: StoredDraft = {
          title,
          content,
          folderId,
          tagIds,
          relations,
          progress,
          savedAt: Date.now(),
        };
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
        setAutosave("saved");
      } catch {
        setAutosave("idle");
      }
    }, 700);
    return () => clearTimeout(t);
  }, [autosaveDrafts, draftKey, title, content, folderId, tagIds, relations, progress]);

  const clearStoredDraft = () => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    setRecoverableDraft(null);
  };

  const restoreDraft = () => {
    if (!recoverableDraft) return;
    setTitle(recoverableDraft.title);
    setContent(recoverableDraft.content);
    setFolderId(recoverableDraft.folderId ?? "none");
    setTagIds(Array.isArray(recoverableDraft.tagIds) ? recoverableDraft.tagIds : []);
    setRelations(Array.isArray(recoverableDraft.relations) ? recoverableDraft.relations : []);
    setProgress(typeof recoverableDraft.progress === "number" ? recoverableDraft.progress : 0);
    setRecoverableDraft(null);
    setAutosave("saved");
    toast.success("Draft restored");
  };

  const markDirty = () => {
    dirty.current = true;
  };

  const validate = (): boolean => {
    const next: Errors = {};
    if (!title.trim()) next.title = "A title is required.";
    else if (title.trim().length < 3) next.title = "Use at least 3 characters.";
    else if (title.trim().length > 120) next.title = "Keep the title under 120 characters.";
    if (!content.trim()) next.content = "Note content cannot be empty.";
    else if (content.trim().length < 20) next.content = "Add at least 20 characters of content.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const applyWrap = (before: string, after: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || "text";
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    setContent(next);
    markDirty();
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const relatable = useMemo(
    () =>
      activeNotes.filter((n) => n.id !== note?.id && !relations.some((r) => r.targetId === n.id)),
    [activeNotes, note?.id, relations],
  );

  const handleSubmit = async () => {
    if (!validate()) {
      toast.error("Please fix the highlighted fields");
      setTab("write");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title,
        content,
        folderId: folderId === "none" ? null : folderId,
        tagIds,
        relations,
        progress,
      };
      if (note) {
        await updateNote(note.id, payload);
        clearStoredDraft();
        toast.success("Note updated");
        await navigate({ to: "/notes/$noteId", params: { noteId: note.id } });
      } else {
        const created = await createNote(payload);
        clearStoredDraft();
        toast.success("Note created");
        await navigate({ to: "/notes/$noteId", params: { noteId: created.id } });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save note");
    } finally {
      setSaving(false);
    }
  };

  const editorPane = (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border p-1.5">
        {TOOLBAR.map(({ icon: Icon, label, wrap }) => (
          <Button
            key={label}
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={label}
            title={label}
            onClick={() => applyWrap(wrap[0], wrap[1])}
          >
            <Icon className="size-4" />
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Code block"
          title="Code block"
          onClick={() => applyWrap("\n```ts\n", "\n```\n")}
        >
          <Code className="size-4 rotate-180" />
        </Button>
      </div>
      <Textarea
        id="content"
        ref={textareaRef}
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          markDirty();
        }}
        placeholder="Write in markdown…"
        className="min-h-[420px] resize-y rounded-none border-0 bg-transparent font-mono text-sm shadow-none focus-visible:ring-0"
        aria-invalid={!!errors.content}
      />
    </div>
  );

  const previewPane = (
    <div className="min-h-[420px] rounded-xl border border-border bg-card p-6">
      {content.trim() ? (
        <Markdown source={content} />
      ) : (
        <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {recoverableDraft && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft/30 px-4 py-3 text-sm">
          <p className="text-foreground">
            An unsaved local draft was found for this note. Would you like to restore it?
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={clearStoredDraft}>
              Discard
            </Button>
            <Button size="sm" onClick={restoreDraft}>
              <RotateCcw className="size-3.5" /> Restore draft
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-foreground">
            {note ? "Edit note" : "New note"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {autosaveDrafts && autosave === "saving" && (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin" /> Saving draft locally…
              </span>
            )}
            {autosaveDrafts && autosave === "saved" && (
              <span className="inline-flex items-center gap-1.5 text-primary">
                <Check className="size-3.5" /> Draft saved in browser
              </span>
            )}
            {(!autosaveDrafts || autosave === "idle") && "Markdown supported"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            onClick={() =>
              void navigate(
                note
                  ? { to: "/notes/$noteId", params: { noteId: note.id } }
                  : { to: "/notes", search: {} },
              )
            }
          >
            <X className="size-4" /> Cancel
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {note ? "Save changes" : "Create note"}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                markDirty();
              }}
              placeholder="e.g. Go Concurrency Patterns"
              aria-invalid={!!errors.title}
            />
            {errors.title && <p className="text-xs text-destructive">{errors.title}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="content">Content</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={livePreview ? "secondary" : "outline"}
                  size="sm"
                  className="hidden h-8 text-xs md:inline-flex"
                  onClick={() => setPreference("livePreview", !livePreview)}
                >
                  <Columns2 className="size-3.5" />
                  Split preview
                </Button>
                <div className={cn(livePreview && "md:hidden")}>
                  <Tabs value={tab} onValueChange={setTab}>
                    <TabsList className="h-8">
                      <TabsTrigger value="write" className="text-xs">
                        Write
                      </TabsTrigger>
                      <TabsTrigger value="preview" className="text-xs">
                        Preview
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
              </div>
            </div>

            {livePreview ? (
              <>
                <div className="hidden gap-4 md:grid md:grid-cols-2">
                  {editorPane}
                  {previewPane}
                </div>
                <div className="md:hidden">{tab === "write" ? editorPane : previewPane}</div>
              </>
            ) : tab === "write" ? (
              editorPane
            ) : (
              previewPane
            )}
            {errors.content && <p className="text-xs text-destructive">{errors.content}</p>}
          </div>
        </div>

        <aside className="space-y-5">
          <div className="space-y-1.5">
            <Label>Folder</Label>
            <Select
              value={folderId}
              onValueChange={(v) => {
                setFolderId(v as ID | "none");
                markDirty();
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No folder</SelectItem>
                {folders.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.parentId ? "— " : ""}
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2.5 rounded-xl border border-border bg-card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="inline-flex items-center gap-1.5">
                <BookOpen className="size-3.5 text-primary" />
                Learning progress
              </Label>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {progress}%
              </span>
            </div>
            <Slider
              min={0}
              max={100}
              step={5}
              value={[progress]}
              aria-label="Learning progress"
              onValueChange={([val]) => {
                if (typeof val === "number") {
                  setProgress(val);
                  markDirty();
                }
              }}
            />
            <div className="flex flex-wrap gap-1">
              {PROGRESS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setProgress(preset);
                    markDirty();
                  }}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[0.7rem] tabular-nums transition-colors",
                    progress === preset
                      ? "border-primary bg-primary-soft/40 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Tags</Label>
            {tags.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tags created yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const on = tagIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setTagIds((prev) =>
                          on ? prev.filter((x) => x !== t.id) : [...prev, t.id],
                        );
                        markDirty();
                      }}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                        on ? "border-transparent" : "border-border text-muted-foreground",
                      )}
                      style={on ? { backgroundColor: `${t.color}2e`, color: t.color } : undefined}
                    >
                      #{t.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Related notes</Label>
            <div className="space-y-2">
              {relations.map((r) => {
                const target = getNote(r.targetId);
                return (
                  <div
                    key={r.targetId}
                    className="flex items-start gap-2 rounded-lg border border-border bg-card p-2.5"
                  >
                    <Link2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">
                        {target?.title ?? "Unknown note"}
                      </p>
                      <Badge variant="secondary" className="mt-1 text-[0.65rem]">
                        {RELATION_LABELS[r.type]}
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={relBusy}
                      aria-label="Remove relationship"
                      onClick={async () => {
                        if (note) {
                          setRelBusy(true);
                          try {
                            await removeRelation(note.id, r.targetId);
                            setRelations((prev) => prev.filter((x) => x.targetId !== r.targetId));
                            toast.success("Relationship removed");
                          } catch (err) {
                            toast.error(
                              err instanceof ApiError
                                ? err.message
                                : "Failed to remove relationship",
                            );
                          } finally {
                            setRelBusy(false);
                          }
                        } else {
                          setRelations((prev) => prev.filter((x) => x.targetId !== r.targetId));
                          markDirty();
                        }
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                );
              })}
              {relations.length === 0 && (
                <p className="text-xs text-muted-foreground">No relationships yet.</p>
              )}
            </div>

            <div className="space-y-2 rounded-lg border border-dashed border-border p-2.5">
              <Select value={relTarget} onValueChange={(v) => setRelTarget(v as ID)}>
                <SelectTrigger className="w-full" aria-label="Note to link">
                  <SelectValue placeholder="Pick a note…" />
                </SelectTrigger>
                <SelectContent>
                  {relatable.map((n) => (
                    <SelectItem key={n.id} value={n.id}>
                      {n.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={relType} onValueChange={(v) => setRelType(v as RelationType)}>
                <SelectTrigger className="w-full" aria-label="Relationship type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(RELATION_LABELS) as RelationType[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {RELATION_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                disabled={!relTarget || relBusy}
                onClick={async () => {
                  if (!relTarget) return;
                  if (note) {
                    setRelBusy(true);
                    try {
                      await addRelation(note.id, relTarget, relType);
                      setRelations((prev) => [...prev, { targetId: relTarget, type: relType }]);
                      setRelTarget("");
                      toast.success("Relationship added");
                    } catch (err) {
                      toast.error(
                        err instanceof ApiError ? err.message : "Failed to add relationship",
                      );
                    } finally {
                      setRelBusy(false);
                    }
                  } else {
                    setRelations((prev) => [...prev, { targetId: relTarget, type: relType }]);
                    markDirty();
                    setRelTarget("");
                    toast.success("Relationship added");
                  }
                }}
              >
                <Link2 className="size-4" /> Add relationship
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
