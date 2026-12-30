import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Clock, Link2, Pencil, Star, Trash2, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Markdown } from "@/components/markdown";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ApiError } from "@/lib/api";
import { formatDate, formatRelative } from "@/lib/format";
import { usePreferences } from "@/lib/preferences";
import { useKnowledge } from "@/lib/store";
import { RELATION_LABELS } from "@/lib/types";
import { cn } from "@/lib/utils";

const PROGRESS_PRESETS = [0, 25, 50, 75, 100] as const;

export const Route = createFileRoute("/notes/$noteId/")({
  head: () => ({
    meta: [
      { title: "Note — Nexora" },
      { name: "description", content: "Read a note, its tags and its related notes." },
      { property: "og:title", content: "Note — Nexora" },
      { property: "og:description", content: "Read a note, its tags and its related notes." },
    ],
  }),
  component: NoteDetail,
});

function NoteDetail() {
  const { noteId } = Route.useParams();
  const navigate = useNavigate();
  const { confirmBeforeDelete } = usePreferences();
  const {
    getNote,
    getTags,
    folderPath,
    toggleFavorite,
    trashNote,
    restoreNote,
    updateNote,
    loading,
  } = useKnowledge();
  const note = getNote(noteId);

  const [progress, setProgress] = useState(note?.progress ?? 0);
  const [confirmTrash, setConfirmTrash] = useState(false);

  useEffect(() => {
    if (note) setProgress(note.progress);
  }, [note]);

  if (loading) return <p className="text-sm text-muted-foreground">Loading note…</p>;
  if (!note) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-sm text-muted-foreground">This note no longer exists.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/notes" search={{}}>
            Back to all notes
          </Link>
        </Button>
      </div>
    );
  }

  const tags = getTags(note.tagIds);
  const path = folderPath(note.folderId);

  const saveProgress = async (next: number) => {
    setProgress(next);
    if (next === note.progress) return;
    try {
      await updateNote(note.id, { progress: next });
      toast.success(next === 100 ? "Marked as completed!" : `Progress updated to ${next}%`);
    } catch (err) {
      setProgress(note.progress);
      toast.error(err instanceof ApiError ? err.message : "Failed to update progress");
    }
  };

  const performTrash = async () => {
    try {
      await trashNote(note.id);
      toast.success("Note moved to Recently Deleted");
      await navigate({ to: "/notes", search: {} });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to move note to trash");
    }
  };

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      {note.deleted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <p className="text-amber-900 dark:text-amber-200">
            This note is currently in <strong>Recently Deleted</strong>.
          </p>
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/trash">Go to Trash</Link>
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                try {
                  await restoreNote(note.id);
                  toast.success("Note restored");
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Failed to restore note");
                }
              }}
            >
              <Undo2 className="size-4" /> Restore note
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm">
          {note.deleted ? (
            <Link to="/trash">
              <ArrowLeft className="size-4" /> Recently Deleted
            </Link>
          ) : (
            <Link to="/notes" search={{}}>
              <ArrowLeft className="size-4" /> All notes
            </Link>
          )}
        </Button>
        {!note.deleted && (
          <div className="flex gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle favorite"
              onClick={async () => {
                try {
                  await toggleFavorite(note.id);
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Failed to update favorite");
                }
              }}
            >
              <Star className={cn("size-4", note.favorite && "fill-primary text-primary")} />
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/notes/$noteId/edit" params={{ noteId: note.id }}>
                <Pencil className="size-4" /> Edit
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Move to trash"
              onClick={() => {
                if (confirmBeforeDelete) {
                  setConfirmTrash(true);
                } else {
                  void performTrash();
                }
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        )}
      </div>

      <header className="space-y-3">
        {path.length > 0 && (
          <p className="text-xs text-muted-foreground">{path.map((f) => f.name).join(" / ")}</p>
        )}
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          {note.title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" /> {note.readingMinutes} min read
          </span>
          <span>Created {formatDate(note.createdAt)}</span>
          <span>Updated {formatRelative(note.updatedAt)}</span>
        </div>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <Badge
                key={t.id}
                variant="secondary"
                className="border-transparent"
                style={{ backgroundColor: `${t.color}1f`, color: t.color }}
              >
                #{t.name}
              </Badge>
            ))}
          </div>
        )}
      </header>

      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <Markdown source={note.content} />
      </div>

      {!note.deleted && (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-foreground">
              <BookOpen className="size-4 text-primary" /> Learning progress
            </h2>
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
              if (typeof val === "number") setProgress(val);
            }}
            onValueCommit={([val]) => {
              if (typeof val === "number") void saveProgress(val);
            }}
          />
          <div className="flex flex-wrap gap-1.5">
            {PROGRESS_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => void saveProgress(preset)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs tabular-nums transition-colors",
                  note.progress === preset
                    ? "border-primary bg-primary-soft/40 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {preset === 100 ? "100% (Completed)" : `${preset}%`}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-foreground">
          <Link2 className="size-4 text-primary" /> Related notes
        </h2>
        <div className="mt-4 space-y-2">
          {note.relations.map((r) => {
            const target = getNote(r.targetId);
            if (!target || target.deleted) return null;
            return (
              <Link
                key={r.targetId}
                to="/notes/$noteId"
                params={{ noteId: r.targetId }}
                className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:border-primary/40"
              >
                <Badge variant="outline" className="shrink-0 text-[0.65rem]">
                  {RELATION_LABELS[r.type]}
                </Badge>
                <span className="truncate text-sm text-foreground">{target.title}</span>
              </Link>
            );
          })}
          {note.relations.filter((r) => {
            const t = getNote(r.targetId);
            return t && !t.deleted;
          }).length === 0 && (
            <p className="text-sm text-muted-foreground">
              No relationships yet — add some from the editor.
            </p>
          )}
        </div>
      </section>

      <AlertDialog open={confirmTrash} onOpenChange={setConfirmTrash}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move to Recently Deleted?</AlertDialogTitle>
            <AlertDialogDescription>
              “{note.title}” will be moved to Recently Deleted. You can restore it any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void performTrash()}>Move to trash</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
