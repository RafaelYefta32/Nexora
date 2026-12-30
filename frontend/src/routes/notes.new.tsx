import { createFileRoute } from "@tanstack/react-router";
import { NoteEditor } from "@/components/note-editor";

export const Route = createFileRoute("/notes/new")({
  head: () => ({
    meta: [
      { title: "New Note — Nexora" },
      {
        name: "description",
        content: "Capture a new note in markdown and link it to what you know.",
      },
      { property: "og:title", content: "New Note — Nexora" },
      { property: "og:description", content: "Write in markdown, tag it, file it, connect it." },
    ],
  }),
  component: () => <NoteEditor />,
});
