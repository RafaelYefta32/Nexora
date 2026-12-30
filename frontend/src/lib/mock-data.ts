import type { ActivityEntry, Folder, Note, Tag } from "./types";

const day = 86_400_000;
const now = Date.now();
const ago = (d: number, h = 0) => new Date(now - d * day - h * 3_600_000).toISOString();

export const mockFolders: Folder[] = [
  { id: "f-eng", name: "Engineering", parentId: null, color: "#6f8f7d", createdAt: ago(300) },
  { id: "f-lang", name: "Languages", parentId: "f-eng", color: "#7f8aa3", createdAt: ago(290) },
  { id: "f-arch", name: "Architecture", parentId: "f-eng", color: "#a3856f", createdAt: ago(280) },
  { id: "f-ai", name: "AI & ML", parentId: null, color: "#8a7fa3", createdAt: ago(260) },
  { id: "f-ai-dl", name: "Deep Learning", parentId: "f-ai", color: "#9b7fa3", createdAt: ago(250) },
  { id: "f-ops", name: "Infrastructure", parentId: null, color: "#6f8aa3", createdAt: ago(240) },
  { id: "f-craft", name: "Craft & Career", parentId: null, color: "#a39b6f", createdAt: ago(200) },
];

export const mockTags: Tag[] = [
  { id: "t-go", name: "golang", color: "#4a9bb0" },
  { id: "t-ts", name: "typescript", color: "#4a6db0" },
  { id: "t-react", name: "react", color: "#4aa3b0" },
  { id: "t-arch", name: "architecture", color: "#a3804a" },
  { id: "t-db", name: "databases", color: "#7a9b4a" },
  { id: "t-ai", name: "machine-learning", color: "#8a4ab0" },
  { id: "t-llm", name: "llm", color: "#b04a8a" },
  { id: "t-perf", name: "performance", color: "#b0764a" },
  { id: "t-testing", name: "testing", color: "#4ab08a" },
  { id: "t-devops", name: "devops", color: "#4a80b0" },
  { id: "t-fundamentals", name: "fundamentals", color: "#8a8a8a" },
];

interface Seed {
  id: string;
  title: string;
  summary: string;
  content: string;
  folderId: string | null;
  tagIds: string[];
  favorite?: boolean;
  progress?: number;
  updated: number;
  created: number;
  relations?: { targetId: string; type: Note["relations"][number]["type"] }[];
}

const seeds: Seed[] = [
  {
    id: "n-go-concurrency",
    title: "Go Concurrency Patterns",
    summary:
      "Goroutines, channels, select, and the worker-pool / fan-in patterns that carry most production Go services.",
    content: `# Go Concurrency Patterns

Concurrency in Go is built on **goroutines** (cheap, scheduler-managed) and **channels** (typed pipes).

## Core rules
- Don't communicate by sharing memory; share memory by communicating.
- A channel's owner is the goroutine that writes and closes it.
- Always pair a goroutine with a way for it to stop (\`context.Context\`).

## Worker pool

\`\`\`go
func pool(ctx context.Context, jobs <-chan Job, n int) <-chan Result {
    out := make(chan Result)
    var wg sync.WaitGroup
    for i := 0; i < n; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for j := range jobs {
                select {
                case out <- process(j):
                case <-ctx.Done():
                    return
                }
            }
        }()
    }
    go func() { wg.Wait(); close(out) }()
    return out
}
\`\`\`

## Gotchas
1. Unbuffered channels are a *rendezvous*, not a queue.
2. \`select\` with a \`default\` turns a blocking op into a poll.
3. Leaked goroutines are the #1 memory leak source in Go services.`,
    folderId: "f-lang",
    tagIds: ["t-go", "t-perf", "t-fundamentals"],
    favorite: true,
    progress: 72,
    updated: 0,
    created: 120,
    relations: [
      { targetId: "n-go-http", type: "related" },
      { targetId: "n-context", type: "prerequisite" },
    ],
  },
  {
    id: "n-context",
    title: "context.Context Deep Dive",
    summary:
      "Cancellation, deadlines and request-scoped values — how context propagation keeps servers from leaking work.",
    content: `# context.Context Deep Dive

A \`Context\` carries a **deadline**, a **cancellation signal** and request-scoped values across API boundaries.

## Guidelines
- Pass \`ctx\` as the first argument, never store it in a struct.
- \`context.WithTimeout\` returns a cancel func — always \`defer cancel()\`.
- Values are for request metadata (trace IDs), not for optional parameters.

\`\`\`go
ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
defer cancel()
rows, err := db.QueryContext(ctx, q)
\`\`\`

Cancellation is *cooperative*: a blocking loop that never checks \`ctx.Done()\` cannot be stopped.`,
    folderId: "f-lang",
    tagIds: ["t-go", "t-fundamentals"],
    progress: 100,
    updated: 2,
    created: 130,
    relations: [{ targetId: "n-go-http", type: "reference" }],
  },
  {
    id: "n-go-http",
    title: "Designing Go REST APIs",
    summary:
      "Handler shape, middleware chains, error envelopes, and a layout that keeps transport separate from domain logic.",
    content: `# Designing Go REST APIs

## Layering
\`\`\`
cmd/api          -> wiring, config, graceful shutdown
internal/http    -> routers, handlers, DTOs
internal/domain  -> entities + business rules (no net/http import)
internal/store   -> persistence adapters
\`\`\`

## Handler shape

\`\`\`go
func (h *NoteHandler) List(w http.ResponseWriter, r *http.Request) {
    q := parseQuery(r.URL.Query())
    notes, err := h.svc.List(r.Context(), q)
    if err != nil {
        writeError(w, err)
        return
    }
    writeJSON(w, http.StatusOK, listResponse{Data: notes})
}
\`\`\`

## Error envelope
Return a stable shape: \`{ "error": { "code": "not_found", "message": "..." } }\`.
Map domain errors to status codes in exactly one place.`,
    folderId: "f-arch",
    tagIds: ["t-go", "t-arch"],
    favorite: true,
    progress: 45,
    updated: 1,
    created: 90,
    relations: [
      { targetId: "n-rest-design", type: "extends" },
      { targetId: "n-context", type: "prerequisite" },
    ],
  },
  {
    id: "n-rest-design",
    title: "REST API Design Principles",
    summary:
      "Resource modelling, idempotency, pagination strategies and versioning decisions that age well.",
    content: `# REST API Design Principles

- **Resources, not verbs.** \`POST /notes\`, not \`POST /createNote\`.
- **Idempotency.** PUT and DELETE must be safe to retry; POST needs an idempotency key.
- **Pagination.** Cursor-based beats offset once data mutates under the reader.
- **Versioning.** Prefix the path (\`/v1\`) and never break a shipped contract.

## Status codes that matter
| Code | Use |
| --- | --- |
| 201 | Created, with \`Location\` |
| 409 | Conflict / uniqueness violation |
| 422 | Semantically invalid payload |
| 429 | Rate limited, with \`Retry-After\` |`,
    folderId: "f-arch",
    tagIds: ["t-arch", "t-fundamentals"],
    progress: 88,
    updated: 4,
    created: 150,
    relations: [{ targetId: "n-ddd", type: "related" }],
  },
  {
    id: "n-ddd",
    title: "Domain-Driven Design in Practice",
    summary:
      "Bounded contexts, aggregates and the anti-corruption layer — applied to a mid-size product team.",
    content: `# Domain-Driven Design in Practice

## Strategic
- **Bounded context**: a model is only consistent inside its boundary.
- **Context map**: name the relationships (partnership, conformist, ACL).

## Tactical
- **Aggregate** = consistency boundary; reference other aggregates by ID only.
- **Value object** = immutable, compared by value (Money, DateRange).
- **Domain event** = past tense fact (\`NoteArchived\`).

> The hard part is not the patterns, it is agreeing on the language.`,
    folderId: "f-arch",
    tagIds: ["t-arch"],
    progress: 30,
    updated: 6,
    created: 180,
  },
  {
    id: "n-ts-types",
    title: "Advanced TypeScript Types",
    summary:
      "Conditional types, mapped types, template literals and inference tricks for library-grade APIs.",
    content: `# Advanced TypeScript Types

\`\`\`ts
type DeepReadonly<T> = {
  readonly [K in keyof T]: T[K] extends object ? DeepReadonly<T[K]> : T[K];
};

type RouteParams<S extends string> =
  S extends \`\${string}:\${infer P}/\${infer Rest}\`
    ? P | RouteParams<Rest>
    : S extends \`\${string}:\${infer P}\`
      ? P
      : never;
\`\`\`

## Rules of thumb
1. Infer, don't annotate — let generics flow from call sites.
2. Discriminated unions beat optional-field soup.
3. \`satisfies\` keeps literal narrowing while checking a contract.`,
    folderId: "f-lang",
    tagIds: ["t-ts", "t-fundamentals"],
    favorite: true,
    progress: 61,
    updated: 3,
    created: 100,
    relations: [{ targetId: "n-react-perf", type: "reference" }],
  },
  {
    id: "n-react-perf",
    title: "React Rendering & Performance",
    summary:
      "Reconciliation, memo boundaries, list virtualisation and how to actually measure before optimising.",
    content: `# React Rendering & Performance

## The mental model
Render -> reconcile -> commit. A re-render is cheap; a re-render that touches the DOM is not.

## Levers, in order
1. Move state **down** to the smallest subtree that needs it.
2. Pass children as props to keep expensive subtrees stable.
3. \`useMemo\` / \`memo\` only after profiling with the React DevTools flamegraph.
4. Virtualise lists past ~200 rows.

## Anti-patterns
- Creating objects/arrays inline as props to memoised children.
- Storing derived data in state instead of computing it during render.`,
    folderId: "f-lang",
    tagIds: ["t-react", "t-perf", "t-ts"],
    progress: 52,
    updated: 5,
    created: 75,
    relations: [{ targetId: "n-state-mgmt", type: "related" }],
  },
  {
    id: "n-state-mgmt",
    title: "Client State vs Server State",
    summary:
      "Why caching libraries replaced global stores, and how to split ephemeral UI state from remote data.",
    content: `# Client State vs Server State

**Server state** is remote, shared, asynchronous and can go stale.
**Client state** is local, synchronous and owned by the UI.

| Concern | Tool |
| --- | --- |
| Remote data, caching, revalidation | TanStack Query |
| Ephemeral UI (modals, toggles) | \`useState\` |
| Cross-cutting app prefs | Context / small store |

Putting server data into a global store means reimplementing caching, dedupe and invalidation by hand.`,
    folderId: "f-lang",
    tagIds: ["t-react", "t-ts", "t-arch"],
    progress: 40,
    updated: 8,
    created: 88,
  },
  {
    id: "n-transformers",
    title: "Transformer Architecture Explained",
    summary:
      "Self-attention, positional encoding, multi-head projections and why the residual stream matters.",
    content: `# Transformer Architecture Explained

## Attention

\`\`\`
Attention(Q, K, V) = softmax(QKᵀ / √d_k) V
\`\`\`

Each token builds a query, compares it to every key, and mixes values by the resulting weights.

## Block
1. LayerNorm -> Multi-head attention -> residual add
2. LayerNorm -> MLP (4x expansion) -> residual add

The **residual stream** is the shared bus every block reads from and writes to; attention moves
information *between* positions, the MLP processes it *within* a position.

## Scaling notes
- Attention is O(n²) in sequence length — hence FlashAttention, sliding windows, and KV caching.`,
    folderId: "f-ai-dl",
    tagIds: ["t-ai", "t-llm", "t-fundamentals"],
    favorite: true,
    progress: 66,
    updated: 1,
    created: 60,
    relations: [
      { targetId: "n-embeddings", type: "prerequisite" },
      { targetId: "n-llm-eval", type: "extends" },
    ],
  },
  {
    id: "n-embeddings",
    title: "Embeddings & Vector Similarity",
    summary:
      "What embedding spaces encode, cosine vs dot product, and practical dimensionality trade-offs.",
    content: `# Embeddings & Vector Similarity

An embedding maps discrete input to a dense vector where **geometry encodes meaning**.

- Cosine similarity ignores magnitude — the default for text.
- Dot product rewards magnitude, useful when norm carries confidence.
- Euclidean distance is equivalent to cosine on normalised vectors.

Higher dimensions capture more nuance but cost memory and index time; 384–1024 dims covers most
retrieval workloads.`,
    folderId: "f-ai",
    tagIds: ["t-ai", "t-fundamentals"],
    progress: 90,
    updated: 9,
    created: 140,
  },
  {
    id: "n-llm-eval",
    title: "Evaluating LLM Systems",
    summary:
      "Golden sets, rubric grading, regression suites and the metrics that survive contact with users.",
    content: `# Evaluating LLM Systems

## Layers of evaluation
1. **Unit**: deterministic assertions on tool calls and schemas.
2. **Golden set**: 100–300 curated inputs with expected properties.
3. **Rubric grading**: structured scoring, run repeatedly for variance.
4. **Online**: thumbs, task completion, escalation rate.

Never ship on vibes; a small, versioned golden set catches more regressions than a large ad-hoc one.`,
    folderId: "f-ai",
    tagIds: ["t-llm", "t-testing"],
    progress: 25,
    updated: 12,
    created: 45,
  },
  {
    id: "n-postgres-index",
    title: "PostgreSQL Indexing Strategies",
    summary:
      "B-tree, GIN, partial and covering indexes — plus reading EXPLAIN ANALYZE without guessing.",
    content: `# PostgreSQL Indexing Strategies

## Choose the index
- **B-tree** — equality and range, the default.
- **GIN** — arrays, jsonb, full-text.
- **BRIN** — huge append-only tables with natural ordering.
- **Partial** — \`WHERE deleted_at IS NULL\` shrinks the index dramatically.

## Reading plans
\`\`\`sql
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;
\`\`\`
Compare **estimated vs actual rows**. A 100x mismatch means stale statistics, not a missing index.

Composite index column order follows the query's equality-then-range shape.`,
    folderId: "f-eng",
    tagIds: ["t-db", "t-perf"],
    progress: 58,
    updated: 7,
    created: 110,
    relations: [{ targetId: "n-caching", type: "related" }],
  },
  {
    id: "n-caching",
    title: "Caching Layers & Invalidation",
    summary:
      "Cache-aside vs write-through, TTL design, stampede protection and naming keys you can reason about.",
    content: `# Caching Layers & Invalidation

## Strategies
- **Cache-aside**: read miss -> load -> populate. Simple, the default.
- **Write-through**: write both; consistent, slower writes.
- **Write-behind**: fast writes, risk of loss.

## Stampedes
Add jitter to TTLs, and use a single-flight lock so one miss doesn't launch 500 identical queries.

Key naming: \`v1:note:{id}\` — version the prefix so a schema change is a one-line invalidation.`,
    folderId: "f-ops",
    tagIds: ["t-perf", "t-db", "t-arch"],
    progress: 35,
    updated: 11,
    created: 160,
  },
  {
    id: "n-docker",
    title: "Docker & Container Fundamentals",
    summary:
      "Layer caching, multi-stage builds, distroless images and the difference between images and namespaces.",
    content: `# Docker & Container Fundamentals

A container is a process with its own namespaces (pid, net, mnt) and cgroup limits — not a VM.

## Multi-stage Go build

\`\`\`dockerfile
FROM golang:1.23 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /app ./cmd/api

FROM gcr.io/distroless/static
COPY --from=build /app /app
ENTRYPOINT ["/app"]
\`\`\`

Order layers from least to most volatile — dependency download before source copy.`,
    folderId: "f-ops",
    tagIds: ["t-devops", "t-fundamentals"],
    progress: 80,
    updated: 14,
    created: 170,
    relations: [{ targetId: "n-observability", type: "related" }],
  },
  {
    id: "n-observability",
    title: "Observability: Logs, Metrics, Traces",
    summary:
      "Structured logging, RED/USE metrics and distributed tracing — instrumenting for questions you haven't asked yet.",
    content: `# Observability: Logs, Metrics, Traces

- **Logs**: structured JSON, one event per line, always carry \`trace_id\`.
- **Metrics**: RED (rate, errors, duration) for services; USE (utilisation, saturation, errors) for resources.
- **Traces**: spans across service boundaries; sample head at 1–10%, tail-sample errors at 100%.

Monitoring answers "is it broken?". Observability answers "why?" without shipping new code.`,
    folderId: "f-ops",
    tagIds: ["t-devops", "t-perf"],
    progress: 20,
    updated: 16,
    created: 190,
  },
  {
    id: "n-testing",
    title: "Testing Strategy That Scales",
    summary:
      "The test pyramid revisited, table-driven tests, fakes over mocks and keeping suites fast enough to run.",
    content: `# Testing Strategy That Scales

## Shape
Many fast unit tests, a meaningful layer of integration tests against real dependencies in
containers, and a thin end-to-end smoke suite on critical journeys.

## Table-driven

\`\`\`go
tests := []struct{
    name string
    in   string
    want Result
}{ /* ... */ }
for _, tt := range tests {
    t.Run(tt.name, func(t *testing.T) { /* ... */ })
}
\`\`\`

Prefer **fakes** (in-memory implementations) to mocks — they test behaviour, not call sequences.`,
    folderId: "f-eng",
    tagIds: ["t-testing", "t-go", "t-fundamentals"],
    progress: 48,
    updated: 10,
    created: 200,
  },
  {
    id: "n-git",
    title: "Git Workflows for Small Teams",
    summary:
      "Trunk-based development, short-lived branches, rebase hygiene and reviewable commit history.",
    content: `# Git Workflows for Small Teams

- Branch off trunk, merge back within 48 hours.
- Rebase your own branch, never a shared one.
- Commits are documentation: imperative subject, body explains *why*.
- Feature flags decouple deploy from release, removing the need for long-lived branches.`,
    folderId: "f-craft",
    tagIds: ["t-devops", "t-fundamentals"],
    progress: 95,
    updated: 20,
    created: 220,
  },
  {
    id: "n-code-review",
    title: "Effective Code Review",
    summary: "What to look for, what to ignore, and how to give feedback that speeds a team up.",
    content: `# Effective Code Review

## Look for
Correctness, boundary conditions, naming, missing tests, and irreversible decisions.

## Let go of
Formatting (automate it), personal style, and hypothetical future requirements.

## Tone
Ask questions instead of issuing verdicts. Distinguish blocking comments from suggestions
explicitly — prefix with \`nit:\` when it isn't blocking.`,
    folderId: "f-craft",
    tagIds: ["t-fundamentals", "t-testing"],
    progress: 70,
    updated: 24,
    created: 240,
    relations: [{ targetId: "n-git", type: "related" }],
  },
  {
    id: "n-systems-design",
    title: "Systems Design Checklist",
    summary:
      "A repeatable path through requirements, estimates, data model, bottlenecks and failure modes.",
    content: `# Systems Design Checklist

1. Clarify functional and non-functional requirements.
2. Estimate: QPS, payload size, storage growth per year.
3. Sketch the API surface first.
4. Data model and access patterns before technology choices.
5. Identify the bottleneck; scale that, not everything.
6. Enumerate failure modes and the degraded experience for each.

Every design is a trade-off; say out loud which axis you optimised.`,
    folderId: "f-arch",
    tagIds: ["t-arch", "t-perf"],
    progress: 15,
    updated: 18,
    created: 210,
    relations: [
      { targetId: "n-caching", type: "reference" },
      { targetId: "n-postgres-index", type: "reference" },
    ],
  },
  {
    id: "n-prompting",
    title: "Structured Prompting Techniques",
    summary:
      "Role framing, few-shot selection, output schemas and decomposition for reliable model output.",
    content: `# Structured Prompting Techniques

- **Constrain the output**: ask for JSON with an explicit schema, then validate.
- **Few-shot**: 3–5 diverse examples beat 20 similar ones.
- **Decompose**: several small deterministic calls outperform one giant instruction.
- **Make failure explicit**: give the model a way to say "insufficient information".`,
    folderId: "f-ai",
    tagIds: ["t-llm", "t-ai"],
    progress: 55,
    updated: 13,
    created: 55,
    relations: [{ targetId: "n-llm-eval", type: "prerequisite" }],
  },
  {
    id: "n-backprop",
    title: "Backpropagation From Scratch",
    summary:
      "The chain rule as a computation graph, gradient flow, and why initialisation and normalisation matter.",
    content: `# Backpropagation From Scratch

Forward pass builds a graph; backward pass applies the chain rule in reverse topological order.

\`\`\`
dL/dx = dL/dy * dy/dx
\`\`\`

## Why training breaks
- **Vanishing gradients** — saturating activations; use ReLU-family + residuals.
- **Exploding gradients** — clip by global norm.
- **Bad init** — scale variance by fan-in (He / Xavier).

Normalisation layers keep activations in a regime where gradients stay informative.`,
    folderId: "f-ai-dl",
    tagIds: ["t-ai", "t-fundamentals"],
    progress: 42,
    updated: 15,
    created: 65,
    relations: [{ targetId: "n-transformers", type: "prerequisite" }],
  },
  {
    id: "n-http3",
    title: "HTTP/2, HTTP/3 and Modern Transport",
    summary:
      "Multiplexing, head-of-line blocking, QUIC over UDP and what it changes for API clients.",
    content: `# HTTP/2, HTTP/3 and Modern Transport

- **HTTP/1.1**: one request per connection at a time; browsers open ~6.
- **HTTP/2**: multiplexed streams over one TCP connection — but TCP-level head-of-line blocking remains.
- **HTTP/3**: QUIC over UDP, per-stream loss recovery, 0-RTT resumption.

For APIs the practical wins are header compression and connection reuse; make sure your client
actually pools connections.`,
    folderId: "f-ops",
    tagIds: ["t-perf", "t-devops"],
    progress: 10,
    updated: 26,
    created: 230,
  },
  {
    id: "n-deleted-1",
    title: "Old Draft: Microservice Notes",
    summary: "Superseded rough notes on splitting the monolith; kept until the new version lands.",
    content: `# Old Draft: Microservice Notes

Rough, unedited. Replaced by *Systems Design Checklist* and *Domain-Driven Design in Practice*.`,
    folderId: "f-arch",
    tagIds: ["t-arch"],
    progress: 0,
    updated: 5,
    created: 260,
  },
  {
    id: "n-deleted-2",
    title: "Scratch: jQuery Snippets",
    summary: "Legacy snippets from a retired project. No longer relevant to the current stack.",
    content: `# Scratch: jQuery Snippets

Kept only for archaeology.`,
    folderId: null,
    tagIds: [],
    progress: 0,
    updated: 21,
    created: 320,
  },
];

const deletedIds = new Set(["n-deleted-1", "n-deleted-2"]);

export const mockNotes: Note[] = seeds.map((s) => ({
  id: s.id,
  title: s.title,
  summary: s.summary,
  content: s.content,
  folderId: s.folderId,
  tagIds: s.tagIds,
  favorite: !!s.favorite,
  deleted: deletedIds.has(s.id),
  deletedAt: deletedIds.has(s.id) ? ago(s.updated) : null,
  createdAt: ago(s.created),
  updatedAt: ago(s.updated, 3),
  readingMinutes: Math.max(2, Math.round(s.content.split(/\s+/).length / 90)),
  progress: s.progress ?? 0,
  relations: s.relations ?? [],
}));

export const mockActivity: ActivityEntry[] = [
  {
    id: "a1",
    kind: "updated",
    noteTitle: "Go Concurrency Patterns",
    noteId: "n-go-concurrency",
    at: ago(0, 3),
  },
  {
    kind: "linked",
    id: "a2",
    noteTitle: "Designing Go REST APIs",
    noteId: "n-go-http",
    at: ago(1, 2),
  },
  {
    id: "a3",
    kind: "favorited",
    noteTitle: "Transformer Architecture Explained",
    noteId: "n-transformers",
    at: ago(1, 9),
  },
  {
    id: "a4",
    kind: "created",
    noteTitle: "Advanced TypeScript Types",
    noteId: "n-ts-types",
    at: ago(3),
  },
  {
    id: "a5",
    kind: "deleted",
    noteTitle: "Old Draft: Microservice Notes",
    noteId: "n-deleted-1",
    at: ago(5),
  },
  {
    id: "a6",
    kind: "updated",
    noteTitle: "PostgreSQL Indexing Strategies",
    noteId: "n-postgres-index",
    at: ago(7),
  },
  {
    id: "a7",
    kind: "created",
    noteTitle: "Caching Layers & Invalidation",
    noteId: "n-caching",
    at: ago(11),
  },
];
