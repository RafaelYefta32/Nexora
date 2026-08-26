import { createFileRoute, Link } from "@tanstack/react-router";
import { NoteEditor } from "@/components/note-editor";
import { Button } from "@/components/ui/button";
import { useKnowledge } from "@/lib/store";

export const Route = createFileRoute("/notes/$noteId/edit")({
  head: () => ({
    meta: [
      { title: "Edit Note — KnowledgeHub" },
      { name: "description", content: "Edit a note's content, folder, tags and relationships." },
      { property: "og:title", content: "Edit Note — KnowledgeHub" },
      { property: "og:description", content: "Update markdown content, tags and note relationships." },
    ],
  }),
  component: EditNote,
});

function EditNote() {
  const { noteId } = Route.useParams();
  const { getNote, loading } = useKnowledge();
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
  return <NoteEditor key={note.id} note={note} />;
}
