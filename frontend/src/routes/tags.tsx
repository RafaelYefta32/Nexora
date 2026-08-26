import { createFileRoute, Link } from "@tanstack/react-router";
import { Hash, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useKnowledge } from "@/lib/store";

const COLORS = ["#4a9bb0", "#4a6db0", "#8a4ab0", "#b04a8a", "#7a9b4a", "#b0764a", "#4ab08a"];

export const Route = createFileRoute("/tags")({
  head: () => ({
    meta: [
      { title: "Tags — KnowledgeHub" },
      { name: "description", content: "Create, recolour and remove the tags that cut across your notes." },
      { property: "og:title", content: "Tags — KnowledgeHub" },
      { property: "og:description", content: "Manage the tag vocabulary of your knowledge base." },
    ],
  }),
  component: TagsPage,
});

function TagsPage() {
  const { tags, noteCountForTag, createTag, updateTag, deleteTag } = useKnowledge();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">Tags</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tags.length} tags across your notes.</p>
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
                <div className="flex gap-2">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Colour ${c}`}
                      aria-pressed={color === c}
                      onClick={() => setColor(c)}
                      className="size-7 rounded-full border-2"
                      style={{ backgroundColor: c, borderColor: color === c ? c : "transparent" }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!name.trim()}
                onClick={async () => {
                  try {
                    await createTag(name.trim(), color);
                    toast.success("Tag created");
                    setName("");
                    setOpen(false);
                  } catch {
                    toast.error("That tag already exists");
                  }
                }}
              >
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {tags.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <Hash className="size-4 shrink-0" style={{ color: t.color }} />
            <Link to="/notes" search={{ tag: t.id }} className="min-w-0 flex-1">
              <span className="truncate text-sm font-medium text-foreground">{t.name}</span>
            </Link>
            <span className="text-xs tabular-nums text-muted-foreground">{noteCountForTag(t.id)}</span>
            <div className="flex gap-1">
              {COLORS.slice(0, 4).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Recolour ${t.name}`}
                  onClick={() => void updateTag(t.id, { color: c })}
                  className="size-4 rounded-full"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`Delete ${t.name}`}
              onClick={async () => {
                await deleteTag(t.id);
                toast.success("Tag deleted");
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
