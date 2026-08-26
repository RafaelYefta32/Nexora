import { createFileRoute } from "@tanstack/react-router";
import { NoteBrowser } from "@/components/note-browser";
import { useKnowledge } from "@/lib/store";

export const Route = createFileRoute("/favorites")({
  head: () => ({
    meta: [
      { title: "Favorites — KnowledgeHub" },
      { name: "description", content: "The notes you starred for quick access." },
      { property: "og:title", content: "Favorites — KnowledgeHub" },
      { property: "og:description", content: "Your starred notes, always one click away." },
    ],
  }),
  component: FavoritesPage,
});

function FavoritesPage() {
  const { favorites } = useKnowledge();
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">Favorites</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The notes you keep coming back to.
        </p>
      </header>
      <NoteBrowser notes={favorites} emptyMessage="Star a note to see it here." />
    </div>
  );
}
