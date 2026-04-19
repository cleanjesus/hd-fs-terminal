// Diagnostic: hit the Human Delta API directly with the key from .env.local
// Usage:  node scripts/ping.mjs
//
// Prints the raw response so we can see exactly what the API expects.

import fs from "node:fs";
import path from "node:path";

// tiny .env.local parser (no deps)
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const KEY = process.env.HUMAN_DELTA_API_KEY;
const BASE = process.env.HUMAN_DELTA_BASE_URL ?? "https://api.humandelta.ai";

if (!KEY) {
  console.error("HUMAN_DELTA_API_KEY missing from .env.local");
  process.exit(1);
}

async function tryCall(label, opts) {
  console.log(`\n── ${label} ──────────────────────────────`);
  console.log(`${opts.method} ${opts.url}`);
  try {
    const res = await fetch(opts.url, {
      method: opts.method,
      headers: opts.headers,
      body: opts.body,
    });
    const text = await res.text();
    console.log(`status: ${res.status}`);
    console.log(`body:   ${text.slice(0, 600)}`);
  } catch (e) {
    console.log("network error:", e.message);
  }
}

// Try a few auth header variants in case the API uses x-api-key instead of Bearer
await tryCall("POST /v1/indexes (Bearer)", {
  method: "POST",
  url: `${BASE}/v1/indexes`,
  headers: {
    Authorization: `Bearer ${KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ url: "https://react.dev" }),
});

await tryCall("POST /v1/indexes (x-api-key)", {
  method: "POST",
  url: `${BASE}/v1/indexes`,
  headers: {
    "x-api-key": KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ url: "https://react.dev" }),
});

await tryCall("GET /v1/indexes (Bearer) — list existing", {
  method: "GET",
  url: `${BASE}/v1/indexes`,
  headers: { Authorization: `Bearer ${KEY}` },
});

await tryCall("POST /v1/indexes (nested website.url)", {
  method: "POST",
  url: `${BASE}/v1/indexes`,
  headers: {
    Authorization: `Bearer ${KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    source_type: "website",
    website: { url: "https://react.dev" },
  }),
});
