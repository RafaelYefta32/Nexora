import { createFileRoute } from "@tanstack/react-router";
import { NoteBrowser } from "@/components/note-browser";
import { useKnowledge } from "@/lib/store";

export const Route = createFileRoute("/notes/")({
  validateSearch: (search: Record<string, unknown>) => {
    const out: { folder?: string; tag?: string } = {};
    if (typeof search["folder"] === "string") out.folder = search["folder"];
    if (typeof search["tag"] === "string") out.tag = search["tag"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "All Notes — Nexora" },
      {
        name: "description",
        content: "Browse, search, filter and sort every note in your personal knowledge base.",
      },
      { property: "og:title", content: "All Notes — Nexora" },
      {
        property: "og:description",
        content: "Search, filter by folder or tag, and switch between grid and list views.",
      },
    ],
  }),
  component: AllNotes,
});

function AllNotes() {
  const { folder, tag } = Route.useSearch();
  const { activeNotes } = useKnowledge();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          All Notes
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Everything you've captured, ready to search and organise.
        </p>
      </header>
      <NoteBrowser
        key={`${folder ?? ""}-${tag ?? ""}`}
        notes={activeNotes}
        initialFolder={folder ?? null}
        initialTag={tag ?? null}
        emptyMessage="No notes match these filters yet."
      />
    </div>
  );
}
