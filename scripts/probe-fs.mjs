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

async function call(body) {
  const res = await fetch(`${BASE}/v1/fs`, { method: "POST", headers: H, body: JSON.stringify(body) });
  const text = await res.text();
  let parsed; try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}
function show(label, r) {
  console.log(`\n── ${label} [${r.status}] ──`);
  console.log(typeof r.body === "string" ? r.body.slice(0, 600) : JSON.stringify(r.body, null, 2).slice(0, 1200));
}

// The error said valid ops are shell, read, stat, write, delete; and it also
// asked for "cmd". So shell op takes a cmd string.
show('{op:"shell", cmd:"ls"}', await call({ op: "shell", cmd: "ls" }));
show('{op:"shell", cmd:"ls /"}', await call({ op: "shell", cmd: "ls /" }));
show('{op:"shell", cmd:"tree"}', await call({ op: "shell", cmd: "tree" }));
show('{op:"shell", cmd:"pwd"}', await call({ op: "shell", cmd: "pwd" }));
show('{op:"shell", cmd:"grep react"}', await call({ op: "shell", cmd: "grep react" }));
show('{op:"stat", path:"/"}', await call({ op: "stat", path: "/" }));
show('{op:"read", path:"/"}', await call({ op: "read", path: "/" }));
