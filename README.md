# Fathom — your onboarding navigator

Point Fathom at any handbook, docs site, or internal wiki and it'll give your
new hires a grounded, cited chat assistant for "how does this place actually
work?" questions. Built on **Human Delta** for crawl + search and **Google
Gemini** for answer synthesis.

## The pitch

New hire week one is 200 tabs of Confluence, Notion, and a handbook nobody has
time to read cover-to-cover. Fathom dives the site once, then surfaces
answers with clickable sources — no hallucinations, no "I don't have access
to that document."

## Stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS
- `humandelta` SDK — crawl, index, vector search
- `@google/genai` — Gemini for grounded answer synthesis

## Setup

```bash
npm install

cp .env.example .env.local
#   HUMAN_DELTA_API_KEY — from dev.humandelta.ai (Keys tab)       [required]
#   GEMINI_API_KEY      — from aistudio.google.com/apikey         [optional]
#
# Without GEMINI_API_KEY the chat will still work — it falls back to raw
# search hits instead of an LLM-synthesized answer.

npm run dev
# open http://localhost:3000
```

## Architecture

```
 browser                  server (Next.js API routes)         Human Delta
 ┌──────────┐  fetch      ┌────────────────────────┐  https   ┌──────────┐
 │ Fathom   │ ──────────▶ │ /api/index  (crawl)    │ ───────▶ │ /v1/indexes
 │ chat UI  │             │ /api/ask    (RAG+LLM)  │          │ /v1/search
 └──────────┘             └────────────────────────┘          └──────────┘
                                      │
                                      └─▶ Google Gemini (answer generation)
```

Your `HUMAN_DELTA_API_KEY` **never leaves the server**.

## Flow

1. **Onboarding** — user pastes a URL. The server calls `POST /v1/indexes`
   to kick off a crawl, then the client polls `GET /v1/indexes/{id}` every
   3s until the job is `completed` (or `failed`).
2. **Chat** — each question hits `/api/ask`, which runs `POST /v1/search`
   over the corpus and feeds the top chunks to Gemini with a grounded
   system prompt. The API returns `{ answer, citations }`.

### A note on search scoping

The Human Delta SDK's `search(query, topK)` call is **org-scoped** — it hits
every index under your API key. Fathom works around this by over-fetching
search results and filtering client-side to hits whose `source_url` shares
the origin of the URL the user just indexed (see `scopeToOrigin` in
`app/api/ask/route.ts`). If you only crawl one site per org key, this is a
no-op. If you mix sources, citations stay clean.

## File map

```
app/
  api/
    index/route.ts    POST create index · GET poll status
    ask/route.ts      POST grounded Q&A (search + Gemini)
  page.tsx            Onboarding → Chat switchboard
components/
  Onboarding.tsx      Splash + crawl-progress UI
  Chat.tsx            Chat UI with citations + persona suggestions
lib/
  humandelta.ts       Singleton HumanDelta SDK client
```

All Human Delta API assumptions live in `lib/humandelta.ts` and the two
route files. If the live API shape drifts, that's where to look first.

## Extending

- **Uploads.** Add a drag-and-drop on the splash that calls
  `POST /v1/documents`, so handbooks-as-PDF work alongside the crawl.
- **Per-user memory.** When your HD key has `fs:write`, write notes to
  `/agent/` via `POST /v1/fs` and inject them into the system prompt.
- **Real index scoping.** When the SDK exposes an `index_id` filter on
  `/v1/search`, swap `scopeToOrigin` for a server-side filter.
- **Multiple sources.** The current UI tracks one source at a time. Swap
  the `source` state for an array and let users toggle between indexes.
