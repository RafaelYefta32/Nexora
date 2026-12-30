import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, FolderIcon, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { useKnowledge } from "@/lib/store";
import type { Folder, ID } from "@/lib/types";

const FOLDER_COLORS = ["#6f8f7d", "#6f8aa3", "#8a7fa3", "#a3856f", "#a39b6f", "#4a9bb0", "#b04a8a"];

export const Route = createFileRoute("/folders")({
  head: () => ({
    meta: [
      { title: "Folders — Nexora" },
      {
        name: "description",
        content: "Organise notes into nested folders and manage your structure.",
      },
      { property: "og:title", content: "Folders — Nexora" },
      { property: "og:description", content: "Create, rename, nest and delete folders." },
    ],
  }),
  component: FoldersPage,
});

function collectInvalidParentIds(rootId: ID, allFolders: Folder[]): Set<ID> {
  const out = new Set<ID>([rootId]);
  const walk = (parentId: ID) => {
    for (const f of allFolders) {
      if (f.parentId === parentId && !out.has(f.id)) {
        out.add(f.id);
        walk(f.id);
      }
    }
  };
  walk(rootId);
  return out;
}

function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {FOLDER_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Colour ${c}`}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className="size-7 rounded-full border-2 transition-transform hover:scale-105"
          style={{
            backgroundColor: c,
            borderColor: value === c ? "var(--foreground)" : "transparent",
          }}
        />
      ))}
    </div>
  );
}

function FolderRow({ folder, depth }: { folder: Folder; depth: number }) {
  const { folders, childFolders, noteCountForFolder, updateFolder, deleteFolder } = useKnowledge();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(folder.name);
  const [parentId, setParentId] = useState<ID | "none">(folder.parentId ?? "none");
  const [color, setColor] = useState(folder.color);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const children = childFolders(folder.id);

  const validParents = useMemo(() => {
    const blocked = collectInvalidParentIds(folder.id, folders);
    return folders.filter((f) => !blocked.has(f.id));
  }, [folder.id, folders]);

  const handleOpenEdit = (open: boolean) => {
    if (open) {
      setName(folder.name);
      setParentId(folder.parentId ?? "none");
      setColor(folder.color);
    }
    setEditing(open);
  };

  return (
    <>
      <div
        className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
        style={{ marginLeft: depth * 20 }}
      >
        <FolderIcon className="size-4 shrink-0" style={{ color: folder.color }} />
        <Link to="/notes" search={{ folder: folder.id }} className="min-w-0 flex-1">
          <span className="truncate text-sm font-medium text-foreground">{folder.name}</span>
        </Link>
        <span className="text-xs tabular-nums text-muted-foreground">
          {noteCountForFolder(folder.id)} notes
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Edit folder"
          onClick={() => handleOpenEdit(true)}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Delete folder"
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      {children.map((c) => (
        <FolderRow key={c.id} folder={c} depth={depth + 1} />
      ))}

      <Dialog open={editing} onOpenChange={handleOpenEdit}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit folder</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`edit-folder-name-${folder.id}`}>Name</Label>
              <Input
                id={`edit-folder-name-${folder.id}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Folder name"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Parent folder</Label>
              <Select value={parentId} onValueChange={(v) => setParentId(v as ID | "none")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Top level</SelectItem>
                  {validParents.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Colour</Label>
              <ColorPicker value={color} onChange={setColor} />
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
                  await updateFolder(folder.id, {
                    name: name.trim(),
                    parentId: parentId === "none" ? null : parentId,
                    color,
                  });
                  toast.success("Folder updated");
                  setEditing(false);
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Failed to update folder");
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

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{folder.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Subfolders are deleted too. Notes inside are kept but moved out of any folder.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                try {
                  await deleteFolder(folder.id);
                  toast.success("Folder deleted");
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Failed to delete folder");
                }
              }}
            >
              Delete folder
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function FoldersPage() {
  const { folders, childFolders, createFolder } = useKnowledge();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState<ID | "none">("none");
  const [color, setColor] = useState<string>(FOLDER_COLORS[0]!);
  const [creating, setCreating] = useState(false);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
            Folders
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {folders.length} folders, nested however you think.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <FolderPlus className="size-4" /> New folder
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New folder</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="folder-name">Name</Label>
                <Input id="folder-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Parent folder</Label>
                <Select value={parentId} onValueChange={(v) => setParentId(v as ID | "none")}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Top level</SelectItem>
                    {folders.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Colour</Label>
                <ColorPicker value={color} onChange={setColor} />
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
                    await createFolder(name.trim(), parentId === "none" ? null : parentId, color);
                    toast.success("Folder created");
                    setName("");
                    setParentId("none");
                    setColor(FOLDER_COLORS[0]!);
                    setOpen(false);
                  } catch (err) {
                    toast.error(err instanceof ApiError ? err.message : "Failed to create folder");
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

      {folders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">
            No folders yet. Create your first folder to organise your notes.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {childFolders(null).map((f) => (
            <FolderRow key={f.id} folder={f} depth={0} />
          ))}
        </div>
      )}

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        Tip: select a folder to filter All Notes <ChevronRight className="size-3" />
      </p>
    </div>
  );
}
