import { createFileRoute, Link } from "@tanstack/react-router";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { NoteEditor } from "@/components/note-editor";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { useKnowledge } from "@/lib/store";

export const Route = createFileRoute("/notes/$noteId/edit")({
  head: () => ({
    meta: [
      { title: "Edit Note — Nexora" },
      { name: "description", content: "Edit a note's content, folder, tags and relationships." },
      { property: "og:title", content: "Edit Note — Nexora" },
      {
        property: "og:description",
        content: "Update markdown content, tags and note relationships.",
      },
    ],
  }),
  component: EditNote,
});

function EditNote() {
  const { noteId } = Route.useParams();
  const { getNote, restoreNote, loading } = useKnowledge();
  const note = getNote(noteId);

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

  if (note.deleted) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-sm text-muted-foreground">
          “{note.title}” is currently in Recently Deleted. Restore it before editing.
        </p>
        <div className="flex justify-center gap-2">
          <Button asChild variant="outline">
            <Link to="/trash">Go to Trash</Link>
          </Button>
          <Button
            onClick={async () => {
              try {
                await restoreNote(note.id);
                toast.success("Note restored — ready to edit");
              } catch (err) {
                toast.error(err instanceof ApiError ? err.message : "Failed to restore note");
              }
            }}
          >
            <Undo2 className="size-4" /> Restore note
          </Button>
        </div>
      </div>
    );
  }

  return <NoteEditor key={note.id} note={note} />;
}
