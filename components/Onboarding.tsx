"use client";

import { useState } from "react";

type Stage = "idle" | "starting" | "polling" | "done" | "error";

type Props = {
  onDone: (meta: { url: string; label: string }) => void;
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

const QUICK_STARTS: Array<{
  label: string;
  url: string;
  tagline: string;
}> = [
  {
    label: "GitLab Handbook",
    url: "https://handbook.gitlab.com",
    tagline: "2000+ pages of how a real company actually runs",
  },
  {
    label: "Stripe Docs",
    url: "https://stripe.com/docs",
    tagline: "Dive into a new payments stack",
  },
  {
    label: "React Docs",
    url: "https://react.dev/learn",
    tagline: "For frontend engineers joining the crew",
  },
];

export default function Onboarding({ onDone }: Props) {
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const [msg, setMsg] = useState<string>("");

  async function start(forced?: { url: string; label: string }) {
    const target = forced?.url ?? url.trim();
    const targetLabel =
      forced?.label ?? (label.trim() || hostname(target) || "knowledge base");
    if (!target) return;
    setStage("starting");
    setMsg("Diving in…");
    try {
      const res = await fetch("/api/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });
      const job = await res.json();
      if (!res.ok) throw new Error(job.error ?? "index failed");

      setStage("polling");
      const startedAt = Date.now();

      while (true) {
        await new Promise((r) => setTimeout(r, 3000));
        const pr = await fetch(`/api/index?id=${encodeURIComponent(job.id)}`);
        const j = await pr.json();
        if (!pr.ok) throw new Error(j.error ?? "poll failed");

        const status = String(j.status ?? j.state ?? "").toLowerCase();
        const elapsed = Math.round((Date.now() - startedAt) / 1000);
        const pages =
          typeof j.page_count === "number"
            ? ` · ${j.page_count} pages surfaced`
            : "";
        setMsg(`${humanize(status)}${pages} · ${elapsed}s`);

        if (TERMINAL.has(status)) {
          if (FAILED.has(status)) {
            throw new Error(j.error_message ?? `indexing ${status}`);
          }
          setStage("done");
          setTimeout(() => onDone({ url: target, label: targetLabel }), 300);
          return;
        }

        if (Date.now() - startedAt > 10 * 60_000) {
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
    <div className="min-h-screen w-full bg-gradient-to-b from-abyss-950 via-abyss-900 to-abyss-950 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl">
        <div className="flex items-center gap-2 mb-8 text-abyss-400 text-sm">
          <span className="inline-flex w-7 h-7 items-center justify-center rounded-lg bg-abyss-800 text-glow-400 font-semibold ring-1 ring-glow-500/30 shadow-[0_0_12px_-2px_rgba(34,211,238,0.4)]">
            F
          </span>
          <span className="font-semibold text-abyss-50">Fathom</span>
          <span className="text-abyss-500">· onboarding navigator</span>
        </div>

        <h1 className="text-4xl font-semibold tracking-tight text-abyss-50 mb-3">
          Dive into your company&apos;s knowledge.
        </h1>
        <p className="text-abyss-300 text-lg leading-relaxed mb-10">
          Point Fathom at any handbook or docs. It&apos;ll chart the depths
          and surface grounded answers to any new-hire question.
        </p>

        <div className="bg-abyss-900 border border-abyss-700 rounded-xl p-6 shadow-xl shadow-abyss-950/50">
          <label className="block text-sm font-medium text-abyss-200 mb-2">
            Handbook or docs URL
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://handbook.yourcompany.com"
              disabled={busy}
              className="flex-1 bg-abyss-950 border border-abyss-700 rounded-lg px-4 py-2.5 text-sm text-abyss-50 placeholder:text-abyss-500 outline-none focus:border-glow-500 focus:ring-2 focus:ring-glow-500/20 disabled:opacity-50"
              onKeyDown={(e) => {
                if (e.key === "Enter") start();
              }}
            />
            <button
              onClick={() => start()}
              disabled={busy || !url.trim()}
              className="px-5 py-2.5 rounded-lg bg-glow-500 text-abyss-950 text-sm font-semibold hover:bg-glow-400 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-[0_0_16px_-4px_rgba(34,211,238,0.6)]"
            >
              {busy ? "Diving…" : "Dive in"}
            </button>
          </div>

          <div className="mt-3 text-sm min-h-[1.5em]">
            {stage === "idle" && (
              <span className="text-abyss-400">
                Any public site. The dive usually takes 1–5 minutes.
              </span>
            )}
            {stage === "starting" && (
              <span className="text-glow-400">● {msg}</span>
            )}
            {stage === "polling" && (
              <span className="text-glow-400">● {msg}</span>
            )}
            {stage === "done" && (
              <span className="text-emerald-400">
                ✓ Surfaced — opening chat…
              </span>
            )}
            {stage === "error" && (
              <span className="text-red-400">✗ {msg}</span>
            )}
          </div>
        </div>

        {!busy && (
          <div className="mt-8">
            <div className="text-xs uppercase tracking-wider text-abyss-500 font-medium mb-3">
              Or try a live dive
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {QUICK_STARTS.map((q) => (
                <button
                  key={q.url}
                  onClick={() => {
                    setUrl(q.url);
                    setLabel(q.label);
                    start({ url: q.url, label: q.label });
                  }}
                  className="text-left p-4 rounded-lg border border-abyss-700 bg-abyss-900 hover:border-glow-500 hover:bg-abyss-800 transition group"
                >
                  <div className="font-medium text-abyss-50 group-hover:text-glow-300">
                    {q.label}
                  </div>
                  <div className="text-xs text-abyss-400 mt-1 leading-relaxed">
                    {q.tagline}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-12 pt-6 border-t border-abyss-800 flex items-center justify-between text-xs text-abyss-500">
          <span>Powered by Human Delta + Gemini · Fathom</span>
          <button
            onClick={() =>
              onDone({ url: "", label: "existing knowledge base" })
            }
            className="hover:text-glow-400"
          >
            Skip to chat →
          </button>
        </div>
      </div>
    </div>
  );
}

function humanize(s: string): string {
  if (!s) return "Diving";
  if (s === "running" || s === "queued") return "Diving";
  if (s === "completed" || s === "succeeded" || s === "success") return "Surfaced";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
