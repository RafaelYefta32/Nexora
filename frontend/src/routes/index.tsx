import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  FileText,
  FolderTree,
  Hash,
  Link2,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { NoteCard } from "@/components/note-card";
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
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatRelative, greeting } from "@/lib/format";
import { usePreferences } from "@/lib/preferences";
import { useKnowledge } from "@/lib/store";
import type { Note } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Nexora" },
      {
        name: "description",
        content:
          "Your knowledge overview: recently updated notes, learning progress and workspace activity.",
      },
      { property: "og:title", content: "Dashboard — Nexora" },
      {
        property: "og:description",
        content: "Track what you've captured, what you're learning and what changed recently.",
      },
    ],
  }),
  component: Dashboard,
});

const ACTIVITY_COPY: Record<string, string> = {
  created: "Created",
  updated: "Updated",
  deleted: "Moved to trash",
  restored: "Restored",
  favorited: "Favorited",
  linked: "Linked",
};

function Dashboard() {
  const { user } = useAuth();
  const { confirmBeforeDelete } = usePreferences();
  const {
    activeNotes,
    favorites,
    folders,
    tags,
    trashedNotes,
    activity,
    getNote,
    trashNote,
    loading,
  } = useKnowledge();
  const [pendingDelete, setPendingDelete] = useState<Note | null>(null);

  const handleRequestDelete = async (note: Note) => {
    if (confirmBeforeDelete) {
      setPendingDelete(note);
      return;
    }
    try {
      await trashNote(note.id);
      toast.success("Note moved to Recently Deleted");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to move note to trash");
    }
  };

  const recent = [...activeNotes]
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
    .slice(0, 6);
  const learning = activeNotes
    .filter((n) => n.progress > 0 && n.progress < 100)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 4);
  const links = activeNotes.reduce((sum, n) => sum + n.relations.length, 0);

  const stats = [
    { label: "Notes", value: activeNotes.length, icon: FileText, to: "/notes" as const },
    { label: "Favorites", value: favorites.length, icon: Star, to: "/favorites" as const },
    { label: "Folders", value: folders.length, icon: FolderTree, to: "/folders" as const },
    { label: "Tags", value: tags.length, icon: Hash, to: "/tags" as const },
    { label: "Links", value: links, icon: Link2, to: "/graph" as const },
    { label: "In trash", value: trashedNotes.length, icon: Trash2, to: "/trash" as const },
  ];

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading your workspace…</p>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section
        className="rounded-3xl border border-border p-6 sm:p-8"
        style={{ backgroundImage: "var(--gradient-hero)" }}
      >
        <p className="text-sm text-muted-foreground">
          {greeting()}, {user?.name ?? "there"}
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Your knowledge, connected.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {activeNotes.length} notes across {folders.length} folders, tied together by {links}{" "}
          explicit relationships. Pick up where you left off, or map the whole thing in the graph.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/notes/new">
              <Sparkles className="size-4" /> Capture a note
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/graph">
              Explore graph <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(({ label, value, icon: Icon, to }) => (
          <Link
            key={label}
            to={to}
            className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
          >
            <Icon className="size-4 text-muted-foreground" />
            <p className="mt-3 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-foreground">Recently updated</h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="/notes" search={{}}>
                View all <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
          {recent.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <p className="text-sm text-muted-foreground">
                You haven't created any notes yet. Capture your first idea to get started.
              </p>
              <Button asChild size="sm" className="mt-4">
                <Link to="/notes/new">
                  <Sparkles className="size-4" /> Create first note
                </Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {recent.map((n) => (
                <NoteCard key={n.id} note={n} onDelete={(note) => void handleRequestDelete(note)} />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center gap-2">
              <BookOpen className="size-4 text-primary" />
              <h2 className="font-serif text-lg font-semibold text-foreground">
                Continue learning
              </h2>
            </div>
            <div className="mt-4 space-y-4">
              {learning.map((n) => (
                <Link
                  key={n.id}
                  to="/notes/$noteId"
                  params={{ noteId: n.id }}
                  className="block space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium text-foreground">{n.title}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {n.progress}%
                    </span>
                  </div>
                  <Progress value={n.progress} className="h-1.5" />
                </Link>
              ))}
              {learning.length === 0 && (
                <p className="text-sm text-muted-foreground">Nothing in progress right now.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-serif text-lg font-semibold text-foreground">Activity</h2>
            {activity.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No activity recorded yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {activity.slice(0, 7).map((a) => {
                  const target = a.noteId ? getNote(a.noteId) : undefined;
                  const canOpen = !!(a.noteId && target && !target.deleted);
                  const content = (
                    <>
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "truncate text-foreground",
                            canOpen && "group-hover:text-primary group-hover:underline",
                          )}
                        >
                          <span className="text-muted-foreground">{ACTIVITY_COPY[a.kind]} </span>
                          {a.noteTitle}
                        </p>
                        <p className="text-xs text-muted-foreground">{formatRelative(a.at)}</p>
                      </div>
                    </>
                  );

                  return (
                    <li key={a.id} className="text-sm">
                      {canOpen ? (
                        <Link
                          to="/notes/$noteId"
                          params={{ noteId: a.noteId! }}
                          className="group flex gap-3"
                        >
                          {content}
                        </Link>
                      ) : (
                        <div className="flex gap-3">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move to Recently Deleted?</AlertDialogTitle>
            <AlertDialogDescription>
              “{pendingDelete?.title}” will be moved to Recently Deleted. You can restore it any
              time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!pendingDelete) return;
                try {
                  await trashNote(pendingDelete.id);
                  toast.success("Note moved to Recently Deleted");
                  setPendingDelete(null);
                } catch (err) {
                  toast.error(
                    err instanceof ApiError ? err.message : "Failed to move note to trash",
                  );
                }
              }}
            >
              Move to trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
