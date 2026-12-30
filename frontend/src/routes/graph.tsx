import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Maximize2, Minus, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useKnowledge } from "@/lib/store";
import type { ID } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/graph")({
  head: () => ({
    meta: [
      { title: "Knowledge Graph — Nexora" },
      {
        name: "description",
        content: "An interactive map of your notes and the relationships between them.",
      },
      { property: "og:title", content: "Knowledge Graph — Nexora" },
      { property: "og:description", content: "Drag, zoom, filter and search your knowledge map." },
    ],
  }),
  component: GraphPage,
});

const WIDTH = 1000;
const HEIGHT = 640;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 3;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function GraphPage() {
  const navigate = useNavigate();
  const { activeNotes, folders, tags, getFolder } = useKnowledge();

  const [search, setSearch] = useState("");
  const [folderId, setFolderId] = useState<ID | "all">("all");
  const [tagId, setTagId] = useState<ID | "all">("all");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [positions, setPositions] = useState<Record<ID, { x: number; y: number }>>({});
  const [dragNode, setDragNode] = useState<ID | null>(null);
  const [selected, setSelected] = useState<ID | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const stateRef = useRef({ zoom, offset });
  stateRef.current = { zoom, offset };

  const descendantFolders = useMemo(() => {
    const map = new Map<ID, Set<ID>>();
    folders.forEach((f) => {
      const set = new Set<ID>([f.id]);
      const walk = (parent: ID) => {
        folders
          .filter((c) => c.parentId === parent)
          .forEach((c) => {
            if (set.has(c.id)) return;
            set.add(c.id);
            walk(c.id);
          });
      };
      walk(f.id);
      map.set(f.id, set);
    });
    return map;
  }, [folders]);

  const visible = useMemo(
    () =>
      activeNotes.filter((n) => {
        if (folderId !== "all") {
          const allowed = descendantFolders.get(folderId);
          if (!n.folderId || !allowed?.has(n.folderId)) return false;
        }
        return tagId === "all" || n.tagIds.includes(tagId);
      }),
    [activeNotes, folderId, tagId, descendantFolders],
  );

  const layout = useMemo(() => {
    const map: Record<ID, { x: number; y: number }> = {};
    const count = visible.length || 1;
    visible.forEach((n, i) => {
      const ring = i % 2 === 0 ? 0.62 : 0.95;
      const angle = (i / count) * Math.PI * 2;
      map[n.id] = {
        x: WIDTH / 2 + Math.cos(angle) * (WIDTH / 2.6) * ring,
        y: HEIGHT / 2 + Math.sin(angle) * (HEIGHT / 2.5) * ring,
      };
    });
    return map;
  }, [visible]);

  const pos = useCallback(
    (id: ID) => positions[id] ?? layout[id] ?? { x: WIDTH / 2, y: HEIGHT / 2 },
    [positions, layout],
  );

  const visibleIds = useMemo(() => new Set(visible.map((n) => n.id)), [visible]);
  const edges = useMemo(
    () =>
      visible.flatMap((n) =>
        n.relations
          .filter((r) => visibleIds.has(r.targetId))
          .map((r) => ({ from: n.id, to: r.targetId, type: r.type })),
      ),
    [visible, visibleIds],
  );

  const matches = useCallback(
    (id: ID, title: string) => {
      const term = search.trim().toLowerCase();
      if (!term) return false;
      return title.toLowerCase().includes(term) || id.toLowerCase().includes(term);
    },
    [search],
  );

  /* wheel zoom anchored at cursor, non-passive */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const { zoom: z, offset: o } = stateRef.current;
      const next = clamp(z * Math.exp(-dy * 0.0015), MIN_ZOOM, MAX_ZOOM);
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const k = next / z;
      setOffset({ x: px - (px - o.x) * k, y: py - (py - o.y) * k });
      setZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const toGraph = (clientX: number, clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      x: (clientX - rect.left - offset.x) / zoom,
      y: (clientY - rect.top - offset.y) / zoom,
    };
  };

  const zoomBy = (factor: number) => {
    const next = clamp(zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const k = next / zoom;
    const cx = (containerRef.current?.clientWidth ?? WIDTH) / 2;
    const cy = (containerRef.current?.clientHeight ?? HEIGHT) / 2;
    setOffset((o) => ({ x: cx - (cx - o.x) * k, y: cy - (cy - o.y) * k }));
    setZoom(next);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          Knowledge Graph
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Drag nodes, pan the canvas, scroll to zoom. {visible.length} notes, {edges.length} links.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Highlight notes…"
            className="pl-9"
            aria-label="Highlight notes in graph"
          />
        </div>
        <Select value={folderId} onValueChange={(v) => setFolderId(v as ID | "all")}>
          <SelectTrigger className="w-[170px]" aria-label="Filter by folder">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All folders</SelectItem>
            {folders.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={tagId} onValueChange={(v) => setTagId(v as ID | "all")}>
          <SelectTrigger className="w-[160px]" aria-label="Filter by tag">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tags</SelectItem>
            {tags.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                #{t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Zoom out"
            onClick={() => zoomBy(1 / 1.25)}
          >
            <Minus className="size-4" />
          </Button>
          <Button variant="outline" size="icon" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
            <Plus className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Reset view"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
              setPositions({});
            }}
          >
            <Maximize2 className="size-4" />
          </Button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative h-[560px] touch-none overflow-hidden rounded-2xl border border-border bg-card select-none"
        onPointerDown={(e) => {
          if (dragNode) return;
          panRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragNode) {
            const p = toGraph(e.clientX, e.clientY);
            setPositions((prev) => ({ ...prev, [dragNode]: p }));
            return;
          }
          const pan = panRef.current;
          if (!pan) return;
          setOffset({ x: pan.ox + (e.clientX - pan.x), y: pan.oy + (e.clientY - pan.y) });
        }}
        onPointerUp={() => {
          panRef.current = null;
          setDragNode(null);
        }}
        onPointerLeave={() => {
          panRef.current = null;
          setDragNode(null);
        }}
      >
        <svg className="size-full" role="img" aria-label="Knowledge graph">
          <g transform={`translate(${offset.x} ${offset.y}) scale(${zoom})`}>
            {edges.map((e, i) => {
              const a = pos(e.from);
              const b = pos(e.to);
              const active = selected === e.from || selected === e.to;
              return (
                <line
                  key={i}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="currentColor"
                  className={active ? "text-primary" : "text-border"}
                  strokeWidth={active ? 2 : 1.2}
                  strokeDasharray={e.type === "reference" ? "5 5" : undefined}
                />
              );
            })}
            {visible.map((n) => {
              const p = pos(n.id);
              const folder = getFolder(n.folderId);
              const hit = matches(n.id, n.title);
              const dim = search.trim() !== "" && !hit;
              const r = 10 + Math.min(10, n.relations.length * 2.5);
              return (
                <g
                  key={n.id}
                  transform={`translate(${p.x} ${p.y})`}
                  className={cn("cursor-pointer", dim && "opacity-25")}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragNode(n.id);
                    setSelected(n.id);
                  }}
                  onDoubleClick={() =>
                    void navigate({ to: "/notes/$noteId", params: { noteId: n.id } })
                  }
                >
                  <circle
                    r={r + (hit || selected === n.id ? 6 : 0)}
                    fill={folder?.color ?? "#8a8a8a"}
                    fillOpacity={hit || selected === n.id ? 0.35 : 0.16}
                  />
                  <circle r={r} fill={folder?.color ?? "#8a8a8a"} />
                  <text
                    y={r + 14}
                    textAnchor="middle"
                    className="fill-foreground text-[11px]"
                    style={{ pointerEvents: "none" }}
                  >
                    {n.title.length > 26 ? `${n.title.slice(0, 26)}…` : n.title}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {visible.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
            <p className="text-sm text-muted-foreground">
              No notes match the current graph filters yet.
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-border bg-background/85 px-3 py-1.5 text-xs text-muted-foreground backdrop-blur">
          Double-click a node to open it · {Math.round(zoom * 100)}%
        </div>
      </div>
    </div>
  );
}
