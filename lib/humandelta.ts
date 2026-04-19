/**
 * Human Delta API client. All shapes here were verified against the live API.
 *
 * Endpoints:
 *   POST /v1/indexes          body: { source_type: "website", website: { url } }
 *                             returns { id, status: "queued" | "running" | ... }
 *   GET  /v1/indexes          list all indexes
 *   GET  /v1/indexes/:id      poll an index
 *   POST /v1/search           body: { query, limit? } -> { results: [...] }
 *   POST /v1/fs               body: { op: "shell", cmd }
 *                             returns { ok, stdout, stderr, exit_code, sources, ... }
 */

const BASE = process.env.HUMAN_DELTA_BASE_URL ?? "https://api.humandelta.ai";
const KEY = process.env.HUMAN_DELTA_API_KEY;

function authHeaders(extra: Record<string, string> = {}): HeadersInit {
  if (!KEY) {
    throw new Error(
      "HUMAN_DELTA_API_KEY is not set. Copy .env.example to .env.local and fill it in."
    );
  }
  return { Authorization: `Bearer ${KEY}`, ...extra };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders(
        init.body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }
      ),
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text();
    const msg = `Human Delta ${res.status} on ${init.method ?? "GET"} ${path}: ${body.slice(0, 1000)}`;
    console.error("[humandelta]", msg);
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

// ---------- /v1/indexes ----------

export type IndexJob = {
  id: string;
  index_id?: string;
  job_id?: string;
  name?: string | null;
  source?: string;
  source_type?: string;
  status: string;
  state?: string;
  page_count?: number;
  error_message?: string | null;
  seed_urls?: string[];
  [k: string]: unknown;
};

export async function startIndex(url: string): Promise<IndexJob> {
  return request<IndexJob>("/v1/indexes", {
    method: "POST",
    body: JSON.stringify({
      source_type: "website",
      website: { url },
    }),
  });
}

export async function getIndex(id: string): Promise<IndexJob> {
  return request<IndexJob>(`/v1/indexes/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

export async function listIndexes(): Promise<IndexJob[]> {
  return request<IndexJob[]>("/v1/indexes", { method: "GET" });
}

const TERMINAL_STATUSES = new Set([
  "completed",
  "succeeded",
  "success",
  "finished",
  "ready",
  "done",
  "failed",
  "error",
  "cancelled",
  "canceled",
]);

export function isIndexDone(job: IndexJob): boolean {
  const s = (job.status ?? job.state ?? "").toLowerCase();
  return TERMINAL_STATUSES.has(s);
}

export function isIndexFailed(job: IndexJob): boolean {
  const s = (job.status ?? job.state ?? "").toLowerCase();
  return s === "failed" || s === "error" || s === "cancelled" || s === "canceled";
}

// ---------- /v1/search ----------

export type SearchHit = {
  chunk_id?: string;
  score?: number;
  raw_score?: number;
  text?: string;
  source_url?: string;
  page_title?: string;
  source_type?: string;
  match_type?: string;
  score_kind?: string;
  [k: string]: unknown;
};

export async function search(
  query: string,
  opts: { limit?: number } = {}
): Promise<{ results: SearchHit[] }> {
  return request("/v1/search", {
    method: "POST",
    body: JSON.stringify({ query, limit: opts.limit ?? 8 }),
  });
}

// ---------- /v1/fs (remote shell) ----------

export type FsShellResponse = {
  ok: boolean;
  op: "shell";
  stdout: string;
  stderr: string;
  exit_code: number;
  truncated?: boolean;
  sources?: Array<{ path?: string; url?: string; [k: string]: unknown }>;
  elapsed_ms?: number;
  [k: string]: unknown;
};

export async function fsShell(cmd: string): Promise<FsShellResponse> {
  return request<FsShellResponse>("/v1/fs", {
    method: "POST",
    body: JSON.stringify({ op: "shell", cmd }),
  });
}
