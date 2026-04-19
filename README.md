# hd-fs — a shell for your knowledge

Built for FullyHacks on top of the **Human Delta** API. Point it at any
website, and you get a real browser terminal where you can `ls`, `cat`,
`grep`, and `| ask "..."` your way through the indexed corpus.

## The pitch

Every other grounded-agent demo is a chat box. This one leans into Human
Delta's unique `/v1/fs` endpoint and turns the entire indexed corpus into
a filesystem you can pipe into an LLM — like `jq` for knowledge.

```
hd:/$ index https://react.dev
hd:/$ ls
docs/  blog/  learn/  reference/
hd:/$ grep "useEffect cleanup" | ask "explain in 3 bullets"
```

## Stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS
- xterm.js for the terminal UI
- Human Delta for crawl + search + `/v1/fs`
- Google Gemini for the `| ask` pipe (optional — graceful fallback if absent)

## Setup

```bash
# 1. install
npm install

# 2. configure
cp .env.example .env.local
#   -> HUMAN_DELTA_API_KEY from dev.humandelta.ai (Keys tab)   [required]
#   -> GEMINI_API_KEY      from aistudio.google.com/apikey     [optional]
#
# If you skip the Gemini key, the `ask` command will print raw search
# results instead of a synthesized answer. Everything else works normally.

# 3. run
npm run dev
# open http://localhost:3000
```

## Architecture

```
 browser                  server (Next.js API routes)         Human Delta
 ┌──────────┐  fetch      ┌────────────────────────┐  https   ┌──────────┐
 │ Terminal │ ──────────▶ │ /api/index             │ ───────▶ │ /v1/indexes
 │ (xterm)  │             │ /api/fs   (proxy)      │          │ /v1/fs
 │          │             │ /api/ask  (RAG+LLM)    │          │ /v1/search
 └──────────┘             └────────────────────────┘          └──────────┘
                                      │
                                      └─▶ Google Gemini (answer generation)
```

Your `HUMAN_DELTA_API_KEY` **never leaves the server**.

## Supported commands

| command                    | does |
| -------------------------- | --- |
| `help`                     | print this list |
| `clear`                    | clear the screen |
| `pwd`                      | show current path |
| `cd <path>`                | change path (client-side state) |
| `ls [path]`                | list entries via `/v1/fs ls` |
| `tree [path]`              | tree view via `/v1/fs tree` |
| `cat <path>`               | print a document via `/v1/fs cat` |
| `grep <pattern> [path]`    | search text via `/v1/fs grep` |
| `ask "<question>"`         | RAG over the whole corpus via `/v1/search` + OpenAI |
| `<cmd> \| ask "<q>"`       | pipe command output as LLM context |

Arrow keys work for history. `Ctrl-C` cancels the current line.

## What to tweak after logging in

The Human Delta docs are auth-gated at build time, so **all** API shape
assumptions live in one file: `lib/humandelta.ts`. If the live API shape
differs (e.g. the request body for `/v1/fs` uses `op` instead of
`action`), fix it there — nothing else needs to change.

The two most likely tweak points:
- Request body for `POST /v1/fs` (`action` / `path` / `pattern` fields)
- Response shape for `POST /v1/search` (the `results[]` field names)

`components/Terminal.tsx` has a `renderFs()` helper that already falls
back to raw JSON if it doesn't recognize the response, so you'll see
*something* on screen while you iterate.

## Demo script (90 seconds)

1. Paste `https://react.dev` on the splash screen → `index`.
2. Once the shell opens: `tree` — shows the site structure.
3. `grep "useEffect"` — exact matches across the corpus.
4. `grep "useEffect" | ask "what is the cleanup function for?"`
   — piped, grounded, cited answer.
5. `cd docs && ls && cat some-doc.md`.
6. `ask "summarize the top-level concepts on this site"`.

## Extending

- **Uploads:** add a drag-and-drop zone on the splash that hits
  `POST /v1/documents`. One more route file, done.
- **Multi-tenant:** each browser session can carry its own index ID; pass
  it through `/api/fs` so users see only their own corpus.
- **More pipes:** `| grep`, `| head`, `| wc -l` are all trivial to add
  since command output is already a string.
