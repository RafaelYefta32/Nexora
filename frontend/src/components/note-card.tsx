import { Link } from "@tanstack/react-router";
import {
  Clock,
  FolderIcon,
  Link2,
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
  Undo2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { useKnowledge } from "@/lib/store";
import type { Note, ViewMode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatRelative } from "@/lib/format";

interface NoteCardProps {
  note: Note;
  view?: ViewMode;
  onDelete?: (note: Note) => void;
  onRestore?: (note: Note) => void;
  onPurge?: (note: Note) => void;
  trashed?: boolean;
}

export function NoteCard({
  note,
  view = "grid",
  onDelete,
  onRestore,
  onPurge,
  trashed,
}: NoteCardProps) {
  const { getTags, getFolder, toggleFavorite } = useKnowledge();
  const tags = getTags(note.tagIds);
  const folder = getFolder(note.folderId);

  const meta = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {folder && (
        <span className="inline-flex items-center gap-1">
          <FolderIcon className="size-3.5" style={{ color: folder.color }} />
          {folder.name}
        </span>
      )}
      <span className="inline-flex items-center gap-1">
        <Clock className="size-3.5" />
        {note.readingMinutes} min
      </span>
      {note.relations.length > 0 && (
        <span className="inline-flex items-center gap-1">
          <Link2 className="size-3.5" />
          {note.relations.length}
        </span>
      )}
      <span>
        {trashed ? `Deleted ${formatRelative(note.deletedAt)}` : formatRelative(note.updatedAt)}
      </span>
    </div>
  );

  const actions = (
    <div className="flex items-center gap-1">
      {!trashed && (
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={note.favorite ? "Remove from favorites" : "Add to favorites"}
          onClick={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
              await toggleFavorite(note.id);
            } catch (err) {
              toast.error(err instanceof ApiError ? err.message : "Failed to update favorite");
            }
          }}
        >
          <Star className={cn("size-4", note.favorite && "fill-primary text-primary")} />
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Note actions"
            onClick={(e) => e.preventDefault()}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {trashed ? (
            <>
              <DropdownMenuItem onSelect={() => onRestore?.(note)}>
                <Undo2 className="mr-2 size-4" /> Restore note
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onSelect={() => onPurge?.(note)}>
                <XCircle className="mr-2 size-4" /> Delete permanently
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem asChild>
                <Link to="/notes/$noteId/edit" params={{ noteId: note.id }}>
                  <Pencil className="mr-2 size-4" /> Edit note
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={async () => {
                  try {
                    await toggleFavorite(note.id);
                  } catch (err) {
                    toast.error(
                      err instanceof ApiError ? err.message : "Failed to update favorite",
                    );
                  }
                }}
              >
                <Star className="mr-2 size-4" />
                {note.favorite ? "Unfavorite" : "Favorite"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onSelect={() => onDelete?.(note)}>
                <Trash2 className="mr-2 size-4" /> Move to trash
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const tagRow = tags.length > 0 && (
    <div className="flex flex-wrap gap-1.5">
      {tags.slice(0, 4).map((t) => (
        <Badge
          key={t.id}
          variant="secondary"
          className="border-transparent text-[0.7rem] font-medium"
          style={{ backgroundColor: `${t.color}1f`, color: t.color }}
        >
          #{t.name}
        </Badge>
      ))}
    </div>
  );

  if (view === "list") {
    return (
      <div className="group flex items-center gap-4 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-primary/40">
        <Link
          to="/notes/$noteId"
          params={{ noteId: note.id }}
          className="min-w-0 flex-1"
          disabled={!!trashed}
        >
          <p className="truncate font-medium text-foreground">{note.title}</p>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">{note.summary}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {meta}
            <div className="hidden sm:block">{tagRow}</div>
          </div>
        </Link>
        {actions}
      </div>
    );
  }

  return (
    <div className="group flex flex-col rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition-all hover:-translate-y-0.5 hover:border-primary/40">
      <div className="flex items-start justify-between gap-2">
        <Link
          to="/notes/$noteId"
          params={{ noteId: note.id }}
          className="min-w-0 flex-1"
          disabled={!!trashed}
        >
          <h3 className="line-clamp-2 font-serif text-lg leading-snug font-semibold text-foreground">
            {note.title}
          </h3>
        </Link>
        {actions}
      </div>
      <Link
        to="/notes/$noteId"
        params={{ noteId: note.id }}
        className="mt-2 flex-1"
        disabled={!!trashed}
      >
        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{note.summary}</p>
      </Link>
      <div className="mt-4 space-y-3">
        {tagRow}
        {meta}
      </div>
    </div>
  );
}
