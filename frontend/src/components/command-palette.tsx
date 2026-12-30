import { useNavigate } from "@tanstack/react-router";
import {
  FileText,
  FolderIcon,
  Hash,
  LayoutDashboard,
  Network,
  Plus,
  Settings,
  Star,
  Trash2,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useKnowledge } from "@/lib/store";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const { activeNotes, folders, tags } = useKnowledge();

  const go = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search notes, folders, tags or actions…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>

        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => go(() => navigate({ to: "/notes/new" }))}>
            <Plus className="mr-2 size-4" /> New note
          </CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/graph" }))}>
            <Network className="mr-2 size-4" /> Open knowledge graph
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Navigation">
          <CommandItem onSelect={() => go(() => navigate({ to: "/" }))}>
            <LayoutDashboard className="mr-2 size-4" /> Dashboard
          </CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/notes" }))}>
            <FileText className="mr-2 size-4" /> All notes
          </CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/favorites" }))}>
            <Star className="mr-2 size-4" /> Favorites
          </CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/trash" }))}>
            <Trash2 className="mr-2 size-4" /> Recently deleted
          </CommandItem>
          <CommandItem onSelect={() => go(() => navigate({ to: "/settings" }))}>
            <Settings className="mr-2 size-4" /> Settings
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Notes">
          {activeNotes.slice(0, 40).map((note) => (
            <CommandItem
              key={note.id}
              value={`${note.title} ${note.summary}`}
              onSelect={() =>
                go(() => navigate({ to: "/notes/$noteId", params: { noteId: note.id } }))
              }
            >
              <FileText className="mr-2 size-4 text-muted-foreground" />
              <span className="truncate">{note.title}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandGroup heading="Folders">
          {folders.map((f) => (
            <CommandItem
              key={f.id}
              value={`folder ${f.name}`}
              onSelect={() => go(() => navigate({ to: "/notes", search: { folder: f.id } }))}
            >
              <FolderIcon className="mr-2 size-4" style={{ color: f.color }} />
              {f.name}
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandGroup heading="Tags">
          {tags.map((t) => (
            <CommandItem
              key={t.id}
              value={`tag ${t.name}`}
              onSelect={() => go(() => navigate({ to: "/notes", search: { tag: t.id } }))}
            >
              <Hash className="mr-2 size-4" style={{ color: t.color }} />
              {t.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
