// Full API probe: poll index → try search → try fs.
// Usage:  node scripts/probe.mjs

import fs from "node:fs";
import path from "node:path";

const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const KEY = process.env.HUMAN_DELTA_API_KEY;
const BASE = process.env.HUMAN_DELTA_BASE_URL ?? "https://api.humandelta.ai";
const H = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function call(method, p, body) {
  const res = await fetch(`${BASE}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let parsed; try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

function show(label, r) {
  console.log(`\n── ${label} [${r.status}] ──`);
  console.log(typeof r.body === "string" ? r.body.slice(0, 800) : JSON.stringify(r.body, null, 2).slice(0, 1200));
}

// 1. list existing
const list = await call("GET", "/v1/indexes");
show("GET /v1/indexes", list);

// 2. pick most recent completed (or the one we just created)
let existing = Array.isArray(list.body) ? list.body : [];
let job = existing[0];

if (!job) {
  const created = await call("POST", "/v1/indexes", {
    source_type: "website",
    website: { url: "https://react.dev" },
  });
  show("POST /v1/indexes (created new)", created);
  job = created.body;
}

const id = job.id ?? job.index_id ?? job.job_id;
console.log(`\nusing index id: ${id}`);

// 3. poll once
const poll = await call("GET", `/v1/indexes/${id}`);
show("GET /v1/indexes/:id", poll);

// 4. try search (a few body shapes)
show("POST /v1/search {query}", await call("POST", "/v1/search", { query: "useEffect" }));
show("POST /v1/search {q}", await call("POST", "/v1/search", { q: "useEffect" }));

// 5. try fs actions
show("POST /v1/fs {action:ls}", await call("POST", "/v1/fs", { action: "ls" }));
show("POST /v1/fs {op:ls}", await call("POST", "/v1/fs", { op: "ls" }));
show("POST /v1/fs {command:ls}", await call("POST", "/v1/fs", { command: "ls" }));
show("POST /v1/fs {action:tree,path:/}", await call("POST", "/v1/fs", { action: "tree", path: "/" }));
