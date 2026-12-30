import { useMemo, useState } from "react";
import { LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { NoteCard } from "@/components/note-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { ApiError } from "@/lib/api";
import { usePreferences } from "@/lib/preferences";
import { useKnowledge } from "@/lib/store";
import type { ID, Note, SortKey, ViewMode } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  notes: Note[];
  emptyMessage: string;
  initialFolder?: ID | null;
  initialTag?: ID | null;
  showFilters?: boolean;
}

const SORTS: { value: SortKey; label: string }[] = [
  { value: "updated", label: "Last updated" },
  { value: "created", label: "Recently created" },
  { value: "title", label: "Title A–Z" },
  { value: "reading", label: "Reading time" },
];

export function NoteBrowser({
  notes,
  emptyMessage,
  initialFolder = null,
  initialTag = null,
  showFilters = true,
}: Props) {
  const { folders, tags, trashNote } = useKnowledge();
  const { confirmBeforeDelete } = usePreferences();
  const [search, setSearch] = useState("");
  const [folderId, setFolderId] = useState<ID | "all">(initialFolder ?? "all");
  const [tagIds, setTagIds] = useState<ID[]>(initialTag ? [initialTag] : []);
  const [sort, setSort] = useState<SortKey>("updated");
  const [view, setView] = useState<ViewMode>("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Note | null>(null);

  const descendants = useMemo(() => {
    const map = new Map<ID, Set<ID>>();
    folders.forEach((f) => {
      const set = new Set<ID>([f.id]);
      const walk = (id: ID) =>
        folders
          .filter((c) => c.parentId === id)
          .forEach((c) => {
            set.add(c.id);
            walk(c.id);
          });
      walk(f.id);
      map.set(f.id, set);
    });
    return map;
  }, [folders]);

  const tagNameById = useMemo(() => {
    const map = new Map<ID, string>();
    tags.forEach((t) => map.set(t.id, t.name.toLowerCase()));
    return map;
  }, [tags]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let out = notes.filter((n) => {
      if (folderId !== "all") {
        const set = descendants.get(folderId);
        if (!n.folderId || !set?.has(n.folderId)) return false;
      }
      if (tagIds.length && !tagIds.every((t) => n.tagIds.includes(t))) return false;
      if (term) {
        const tagText = n.tagIds.map((id) => tagNameById.get(id) ?? "").join(" ");
        const haystack = `${n.title} ${n.summary} ${n.content} ${tagText}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
    out = [...out].sort((a, b) => {
      switch (sort) {
        case "title":
          return a.title.localeCompare(b.title);
        case "created":
          return +new Date(b.createdAt) - +new Date(a.createdAt);
        case "reading":
          return b.readingMinutes - a.readingMinutes;
        default:
          return +new Date(b.updatedAt) - +new Date(a.updatedAt);
      }
    });
    return out;
  }, [notes, search, folderId, tagIds, sort, descendants, tagNameById]);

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

  const activeFilters = (folderId !== "all" ? 1 : 0) + tagIds.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search these notes…"
            className="pl-9"
            aria-label="Search notes"
          />
        </div>

        {showFilters && (
          <Button
            variant={filtersOpen || activeFilters ? "secondary" : "outline"}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <SlidersHorizontal className="size-4" />
            Filters
            {activeFilters > 0 && (
              <Badge variant="default" className="ml-1 h-5 px-1.5 tabular-nums">
                {activeFilters}
              </Badge>
            )}
          </Button>
        )}

        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger className="w-[165px]" aria-label="Sort notes">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center rounded-lg border border-border p-0.5">
          {(["grid", "list"] as const).map((mode) => {
            const Icon = mode === "grid" ? LayoutGrid : List;
            return (
              <button
                key={mode}
                type="button"
                aria-label={`${mode} view`}
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  view === mode
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
              </button>
            );
          })}
        </div>
      </div>

      {showFilters && filtersOpen && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-4">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Folder
            </p>
            <Select value={folderId} onValueChange={(v) => setFolderId(v as ID | "all")}>
              <SelectTrigger className="w-full sm:w-72">
                <SelectValue placeholder="All folders" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All folders</SelectItem>
                {folders.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.parentId ? "— " : ""}
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Tags
            </p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => {
                const on = tagIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setTagIds((prev) => (on ? prev.filter((x) => x !== t.id) : [...prev, t.id]))
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      on
                        ? "border-transparent text-foreground"
                        : "border-border text-muted-foreground",
                    )}
                    style={on ? { backgroundColor: `${t.color}2e`, color: t.color } : undefined}
                  >
                    #{t.name}
                  </button>
                );
              })}
            </div>
          </div>

          {activeFilters > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFolderId("all");
                setTagIds([]);
              }}
            >
              <X className="size-4" /> Clear filters
            </Button>
          )}
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        {filtered.length} {filtered.length === 1 ? "note" : "notes"}
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        </div>
      ) : (
        <div
          className={cn(
            view === "grid" ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3" : "flex flex-col gap-2",
          )}
        >
          {filtered.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              view={view}
              onDelete={(note) => void handleRequestDelete(note)}
            />
          ))}
        </div>
      )}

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
