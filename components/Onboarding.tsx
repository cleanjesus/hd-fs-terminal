"use client";

import { useState } from "react";

type Stage = "idle" | "starting" | "polling" | "done" | "error";

type Props = {
  onDone: () => void;
};

const TERMINAL = new Set([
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
const FAILED = new Set(["failed", "error", "cancelled", "canceled"]);

export default function Onboarding({ onDone }: Props) {
  const [url, setUrl] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const [msg, setMsg] = useState<string>("");

  async function start() {
    if (!url.trim()) return;
    setStage("starting");
    setMsg("starting crawl…");
    try {
      const res = await fetch("/api/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const job = await res.json();
      if (!res.ok) throw new Error(job.error ?? "index failed");

      setStage("polling");
      const start = Date.now();

      while (true) {
        await new Promise((r) => setTimeout(r, 3000));
        const pr = await fetch(`/api/index?id=${encodeURIComponent(job.id)}`);
        const j = await pr.json();
        if (!pr.ok) throw new Error(j.error ?? "poll failed");

        const status = String(j.status ?? j.state ?? "").toLowerCase();
        const elapsed = Math.round((Date.now() - start) / 1000);
        const pages =
          typeof j.page_count === "number" ? ` · ${j.page_count} pages` : "";
        setMsg(`${status || "?"}${pages} · ${elapsed}s`);

        if (TERMINAL.has(status)) {
          if (FAILED.has(status)) {
            throw new Error(j.error_message ?? `indexing ${status}`);
          }
          setStage("done");
          setTimeout(onDone, 400);
          return;
        }

        if (Date.now() - start > 10 * 60_000) {
          throw new Error("timed out after 10 minutes");
        }
      }
    } catch (e: unknown) {
      setStage("error");
      setMsg(e instanceof Error ? e.message : "unknown error");
    }
  }

  const busy = stage === "starting" || stage === "polling";

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-xl bg-term-panel border border-term-border rounded-lg p-8 shadow-2xl">
        <div className="flex items-center gap-2 mb-6 text-term-muted text-xs">
          <span className="w-2 h-2 rounded-full bg-red-500/70" />
          <span className="w-2 h-2 rounded-full bg-yellow-500/70" />
          <span className="w-2 h-2 rounded-full bg-green-500/70" />
          <span className="ml-2">hd-fs ~ terminal</span>
        </div>

        <h1 className="text-2xl font-semibold mb-2">
          <span className="text-term-green">hd-fs</span>
          <span className="text-term-muted"> — </span>
          <span>a shell for your knowledge</span>
        </h1>
        <p className="text-term-muted text-sm mb-6">
          Index any website, then navigate it like a filesystem.{" "}
          <code className="text-term-amber">ls</code>,{" "}
          <code className="text-term-amber">cat</code>,{" "}
          <code className="text-term-amber">grep</code>, and pipe into an LLM
          with <code className="text-term-amber">| ask</code>.
        </p>

        <label className="block text-xs text-term-muted mb-2">
          website to index
        </label>
        <div className="flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://react.dev"
            disabled={busy}
            className="flex-1 bg-term-bg border border-term-border rounded px-3 py-2 text-sm outline-none focus:border-term-cyan disabled:opacity-50"
            onKeyDown={(e) => {
              if (e.key === "Enter") start();
            }}
          />
          <button
            onClick={start}
            disabled={busy || !url.trim()}
            className="px-4 py-2 rounded bg-term-green/90 text-black text-sm font-medium hover:bg-term-green disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? "indexing…" : "index"}
          </button>
        </div>

        <div className="mt-4 text-xs font-mono min-h-[1.5em]">
          {stage === "idle" && (
            <span className="text-term-muted">
              tip: try{" "}
              <code className="text-term-amber">https://react.dev</code>, or
              click skip to explore what&apos;s already indexed
            </span>
          )}
          {stage === "starting" && (
            <span className="text-term-cyan">{msg}</span>
          )}
          {stage === "polling" && (
            <span className="text-term-cyan">● {msg}</span>
          )}
          {stage === "done" && (
            <span className="text-term-green">✓ ready — opening shell…</span>
          )}
          {stage === "error" && (
            <span className="text-red-400">✗ {msg}</span>
          )}
        </div>

        <div className="mt-8 border-t border-term-border pt-4 flex items-center justify-between text-xs text-term-muted">
          <span>powered by Human Delta</span>
          <button
            onClick={onDone}
            className="hover:text-term-cyan"
            title="skip indexing and go straight to the shell"
          >
            skip →
          </button>
        </div>
      </div>
    </div>
  );
}
