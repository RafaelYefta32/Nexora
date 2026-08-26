import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Clock, Link2, Pencil, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useKnowledge } from "@/lib/store";
import { RELATION_LABELS } from "@/lib/types";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notes/$noteId/")({
  head: () => ({
    meta: [
      { title: "Note — KnowledgeHub" },
      { name: "description", content: "Read a note, its tags and its related notes." },
      { property: "og:title", content: "Note — KnowledgeHub" },
      { property: "og:description", content: "Read a note, its tags and its related notes." },
    ],
  }),
  component: NoteDetail,
});

function NoteDetail() {
  const { noteId } = Route.useParams();
  const navigate = useNavigate();
  const { getNote, getTags, getFolder, folderPath, toggleFavorite, trashNote, loading } = useKnowledge();
  const note = getNote(noteId);

  if (loading) return <p className="text-sm text-muted-foreground">Loading note…</p>;
  if (!note) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-sm text-muted-foreground">This note no longer exists.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/notes" search={{}}>Back to all notes</Link>
        </Button>
      </div>
    );
  }

  const tags = getTags(note.tagIds);
  const path = folderPath(note.folderId);

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/notes" search={{}}>
            <ArrowLeft className="size-4" /> All notes
          </Link>
        </Button>
        <div className="flex gap-1.5">
          <Button variant="ghost" size="icon" aria-label="Toggle favorite" onClick={() => void toggleFavorite(note.id)}>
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
            onClick={async () => {
              await trashNote(note.id);
              toast.success("Note moved to Recently Deleted");
              await navigate({ to: "/notes", search: {} });
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      <header className="space-y-3">
        {path.length > 0 && (
          <p className="text-xs text-muted-foreground">{path.map((f) => f.name).join(" / ")}</p>
        )}
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">{note.title}</h1>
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

      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-foreground">
          <Link2 className="size-4 text-primary" /> Related notes
        </h2>
        <div className="mt-4 space-y-2">
          {note.relations.map((r) => {
            const target = getNote(r.targetId);
            if (!target) return null;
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
          {note.relations.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No relationships yet — add some from the editor.
            </p>
          )}
        </div>
      </section>
    </article>
  );
}
