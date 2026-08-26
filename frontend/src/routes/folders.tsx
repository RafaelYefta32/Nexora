import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, FolderIcon, FolderPlus, Pencil, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useKnowledge } from "@/lib/store";
import type { Folder, ID } from "@/lib/types";

export const Route = createFileRoute("/folders")({
  head: () => ({
    meta: [
      { title: "Folders — KnowledgeHub" },
      { name: "description", content: "Organise notes into nested folders and manage your structure." },
      { property: "og:title", content: "Folders — KnowledgeHub" },
      { property: "og:description", content: "Create, rename, nest and delete folders." },
    ],
  }),
  component: FoldersPage,
});

function FolderRow({ folder, depth }: { folder: Folder; depth: number }) {
  const { childFolders, noteCountForFolder, renameFolder, deleteFolder } = useKnowledge();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(folder.name);
  const [confirming, setConfirming] = useState(false);
  const children = childFolders(folder.id);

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
        <Button variant="ghost" size="icon" className="size-8" aria-label="Rename folder" onClick={() => setRenaming(true)}>
          <Pencil className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Delete folder" onClick={() => setConfirming(true)}>
          <Trash2 className="size-4" />
        </Button>
      </div>

      {children.map((c) => (
        <FolderRow key={c.id} folder={c} depth={depth + 1} />
      ))}

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
          </DialogHeader>
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Folder name" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenaming(false)}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim()}
              onClick={async () => {
                await renameFolder(folder.id, name.trim());
                toast.success("Folder renamed");
                setRenaming(false);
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
                await deleteFolder(folder.id);
                toast.success("Folder deleted");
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">Folders</h1>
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
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!name.trim()}
                onClick={async () => {
                  await createFolder(name.trim(), parentId === "none" ? null : parentId);
                  toast.success("Folder created");
                  setName("");
                  setParentId("none");
                  setOpen(false);
                }}
              >
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </header>

      <div className="space-y-2">
        {childFolders(null).map((f) => (
          <FolderRow key={f.id} folder={f} depth={0} />
        ))}
      </div>

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        Tip: select a folder to filter All Notes <ChevronRight className="size-3" />
      </p>
    </div>
  );
}
