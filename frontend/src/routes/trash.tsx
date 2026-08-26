import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { NoteCard } from "@/components/note-card";
import { Button } from "@/components/ui/button";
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
import { useKnowledge } from "@/lib/store";
import type { Note } from "@/lib/types";

export const Route = createFileRoute("/trash")({
  head: () => ({
    meta: [
      { title: "Recently Deleted — KnowledgeHub" },
      { name: "description", content: "Restore deleted notes or remove them permanently." },
      { property: "og:title", content: "Recently Deleted — KnowledgeHub" },
      { property: "og:description", content: "Restore deleted notes or remove them permanently." },
    ],
  }),
  component: TrashPage,
});

function TrashPage() {
  const { trashedNotes, restoreNote, purgeNote, emptyTrash } = useKnowledge();
  const [pending, setPending] = useState<Note | null>(null);
  const [emptying, setEmptying] = useState(false);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
            Recently Deleted
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Notes stay here until you delete them permanently.
          </p>
        </div>
        {trashedNotes.length > 0 && (
          <Button variant="outline" onClick={() => setEmptying(true)}>
            <Trash2 className="size-4" /> Empty trash
          </Button>
        )}
      </header>

      {trashedNotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">Nothing here. Your trash is empty.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {trashedNotes.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              trashed
              onRestore={async (note) => {
                await restoreNote(note.id);
                toast.success("Note restored");
              }}
              onPurge={setPending}
            />
          ))}
        </div>
      )}

      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              “{pending?.title}” will be gone for good, along with every link pointing at it. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!pending) return;
                await purgeNote(pending.id);
                toast.success("Note permanently deleted");
                setPending(null);
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={emptying} onOpenChange={setEmptying}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty Recently Deleted?</AlertDialogTitle>
            <AlertDialogDescription>
              All {trashedNotes.length} notes in the trash will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await emptyTrash();
                toast.success("Trash emptied");
                setEmptying(false);
              }}
            >
              Delete all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
