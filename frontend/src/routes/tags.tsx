import { createFileRoute, Link } from "@tanstack/react-router";
import { Hash, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { useKnowledge } from "@/lib/store";
import type { Tag } from "@/lib/types";

const COLORS = ["#4a9bb0", "#4a6db0", "#8a4ab0", "#b04a8a", "#7a9b4a", "#b0764a", "#4ab08a"];

export const Route = createFileRoute("/tags")({
  head: () => ({
    meta: [
      { title: "Tags — Nexora" },
      {
        name: "description",
        content: "Create, recolour and remove the tags that cut across your notes.",
      },
      { property: "og:title", content: "Tags — Nexora" },
      { property: "og:description", content: "Manage the tag vocabulary of your knowledge base." },
    ],
  }),
  component: TagsPage,
});

function TagCard({ tag }: { tag: Tag }) {
  const { noteCountForTag, updateTag, deleteTag } = useKnowledge();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [saving, setSaving] = useState(false);

  const handleOpenEdit = (open: boolean) => {
    if (open) {
      setName(tag.name);
      setColor(tag.color);
    }
    setEditing(open);
  };

  return (
    <>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <Hash className="size-4 shrink-0" style={{ color: tag.color }} />
        <Link to="/notes" search={{ tag: tag.id }} className="min-w-0 flex-1">
          <span className="truncate text-sm font-medium text-foreground">{tag.name}</span>
        </Link>
        <span className="text-xs tabular-nums text-muted-foreground">
          {noteCountForTag(tag.id)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Edit ${tag.name}`}
          onClick={() => handleOpenEdit(true)}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Delete ${tag.name}`}
          onClick={async () => {
            try {
              await deleteTag(tag.id);
              toast.success("Tag deleted");
            } catch (err) {
              toast.error(err instanceof ApiError ? err.message : "Failed to delete tag");
            }
          }}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      <Dialog open={editing} onOpenChange={handleOpenEdit}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit tag</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`edit-tag-name-${tag.id}`}>Name</Label>
              <Input
                id={`edit-tag-name-${tag.id}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="distributed-systems"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Colour</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Colour ${c}`}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    className="size-7 rounded-full border-2 transition-transform hover:scale-105"
                    style={{
                      backgroundColor: c,
                      borderColor: color === c ? "var(--foreground)" : "transparent",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim() || saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await updateTag(tag.id, { name: name.trim(), color });
                  toast.success("Tag updated");
                  setEditing(false);
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Failed to update tag");
                } finally {
                  setSaving(false);
                }
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TagsPage() {
  const { tags, createTag } = useKnowledge();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(COLORS[0]!);
  const [creating, setCreating] = useState(false);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">Tags</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tags.length} tags across your notes.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="size-4" /> New tag
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New tag</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="tag-name">Name</Label>
                <Input
                  id="tag-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="distributed-systems"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Colour</Label>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Colour ${c}`}
                      aria-pressed={color === c}
                      onClick={() => setColor(c)}
                      className="size-7 rounded-full border-2 transition-transform hover:scale-105"
                      style={{
                        backgroundColor: c,
                        borderColor: color === c ? "var(--foreground)" : "transparent",
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={creating}>
                Cancel
              </Button>
              <Button
                disabled={!name.trim() || creating}
                onClick={async () => {
                  setCreating(true);
                  try {
                    await createTag(name.trim(), color);
                    toast.success("Tag created");
                    setName("");
                    setColor(COLORS[0]!);
                    setOpen(false);
                  } catch (err) {
                    toast.error(err instanceof ApiError ? err.message : "Failed to create tag");
                  } finally {
                    setCreating(false);
                  }
                }}
              >
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </header>

      {tags.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">
            No tags yet. Create tags to connect themes across different folders.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {tags.map((t) => (
            <TagCard key={t.id} tag={t} />
          ))}
        </div>
      )}
    </div>
  );
}
