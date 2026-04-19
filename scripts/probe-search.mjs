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

const res = await fetch(`${BASE}/v1/search`, {
  method: "POST",
  headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: "useState", limit: 2 }),
});
console.log("status", res.status);
console.log(JSON.stringify(await res.json(), null, 2));
