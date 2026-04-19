"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export type Citation = {
  title?: string;
  url?: string;
  snippet?: string;
  score?: number;
};

type Message =
  | {
      id: string;
      role: "user";
      content: string;
    }
  | {
      id: string;
      role: "assistant";
      content: string;
      citations: Citation[];
      pending?: boolean;
    };

type Props = {
  sourceLabel: string;
  sourceUrl: string;
  onReset: () => void;
};

const SUGGESTIONS_BY_ROLE: Record<string, string[]> = {
  newhire: [
    "What is this company's mission?",
    "How does compensation work here?",
    "Walk me through the onboarding process.",
    "What are the working hours and time-off policies?",
  ],
  engineer: [
    "What's the engineering org structure?",
    "How do code reviews work?",
    "What's the on-call rotation like?",
    "How do we handle incidents?",
  ],
  people: [
    "What's the policy on remote work?",
    "How are promotions handled?",
    "What benefits are available?",
    "How does performance review work?",
  ],
};

export default function Chat({ sourceLabel, sourceUrl, onReset }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [persona, setPersona] = useState<keyof typeof SUGGESTIONS_BY_ROLE>(
    "newhire"
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const suggestions = useMemo(() => SUGGESTIONS_BY_ROLE[persona], [persona]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  async function send(question: string) {
    if (!question.trim() || sending) return;
    const userMsg: Message = {
      id: rid(),
      role: "user",
      content: question.trim(),
    };
    const pendingId = rid();
    setMessages((m) => [
      ...m,
      userMsg,
      {
        id: pendingId,
        role: "assistant",
        content: "",
        citations: [],
        pending: true,
      },
    ]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          sourceUrl: sourceUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "request failed");

      setMessages((m) =>
        m.map((msg) =>
          msg.id === pendingId
            ? {
                id: pendingId,
                role: "assistant" as const,
                content: data.answer ?? "(empty answer)",
                citations: Array.isArray(data.citations) ? data.citations : [],
              }
            : msg
        )
      );
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "unknown error";
      setMessages((m) =>
        m.map((msg) =>
          msg.id === pendingId
            ? {
                id: pendingId,
                role: "assistant" as const,
                content: `Sorry — I hit a riptide: ${errMsg}`,
                citations: [],
              }
            : msg
        )
      );
    } finally {
      setSending(false);
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }

  const isEmpty = messages.length === 0;

  return (
    <div className="min-h-screen w-full flex flex-col bg-abyss-950">
      {/* Header */}
      <header className="border-b border-abyss-800 bg-abyss-950/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex w-7 h-7 items-center justify-center rounded-lg bg-abyss-800 text-glow-400 font-semibold text-sm ring-1 ring-glow-500/30 shadow-[0_0_12px_-2px_rgba(34,211,238,0.4)]">
              F
            </span>
            <div>
              <div className="font-semibold text-abyss-50 text-sm leading-tight">
                Fathom
              </div>
              <div className="text-xs text-abyss-400 leading-tight">
                {sourceLabel}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={persona}
              onChange={(e) =>
                setPersona(e.target.value as keyof typeof SUGGESTIONS_BY_ROLE)
              }
              className="text-xs bg-abyss-900 border border-abyss-700 rounded-md px-2 py-1.5 text-abyss-200 focus:outline-none focus:border-glow-500"
            >
              <option value="newhire">New hire</option>
              <option value="engineer">Engineer</option>
              <option value="people">People ops</option>
            </select>
            <button
              onClick={onReset}
              className="text-xs text-abyss-400 hover:text-glow-400 px-2 py-1.5"
            >
              Change source
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        style={{ scrollbarGutter: "stable" }}
      >
        <div className="max-w-3xl mx-auto px-4 py-8">
          {isEmpty ? (
            <EmptyState
              sourceLabel={sourceLabel}
              sourceUrl={sourceUrl}
              suggestions={suggestions}
              onPick={send}
            />
          ) : (
            <div className="space-y-6">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-abyss-800 bg-abyss-950">
        <div className="max-w-3xl mx-auto px-4 py-3">
          <div className="flex items-end gap-2 rounded-xl border border-abyss-700 bg-abyss-900 focus-within:border-glow-500 focus-within:ring-2 focus-within:ring-glow-500/20 transition p-2">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder={`Ask anything about ${sourceLabel}…`}
              rows={1}
              className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-abyss-50 placeholder:text-abyss-500 outline-none max-h-40"
              disabled={sending}
            />
            <button
              onClick={() => send(input)}
              disabled={sending || !input.trim()}
              className="shrink-0 h-8 w-8 rounded-lg bg-glow-500 hover:bg-glow-400 text-abyss-950 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition shadow-[0_0_12px_-3px_rgba(34,211,238,0.5)]"
              aria-label="Send"
            >
              <SendIcon />
            </button>
          </div>
          <div className="text-[11px] text-abyss-500 mt-1.5 px-2">
            Grounded in {sourceLabel}. Enter to surface · Shift+Enter for
            newline.
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  sourceLabel,
  sourceUrl,
  suggestions,
  onPick,
}: {
  sourceLabel: string;
  sourceUrl: string;
  suggestions: string[];
  onPick: (q: string) => void;
}) {
  return (
    <div className="animate-fade-in">
      <div className="mb-10">
        <div className="inline-flex w-12 h-12 items-center justify-center rounded-xl bg-abyss-800 text-glow-400 font-semibold text-lg mb-4 ring-1 ring-glow-500/30 shadow-[0_0_20px_-4px_rgba(34,211,238,0.5)]">
          F
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-abyss-50 mb-2">
          Hi — I&apos;m Fathom, your onboarding navigator.
        </h1>
        <p className="text-abyss-300 leading-relaxed">
          I&apos;ve charted{" "}
          {sourceUrl ? (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-glow-400 hover:text-glow-300 hover:underline"
            >
              {sourceLabel}
            </a>
          ) : (
            <span className="font-medium text-abyss-100">{sourceLabel}</span>
          )}
          . Ask me anything and I&apos;ll surface the answer with sources you
          can verify.
        </p>
      </div>

      <div className="text-xs uppercase tracking-wider text-abyss-500 font-medium mb-3">
        Suggested questions
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        {suggestions.map((q) => (
          <button
            key={q}
            onClick={() => onPick(q)}
            className="text-left px-4 py-3 rounded-lg border border-abyss-700 bg-abyss-900 hover:border-glow-500 hover:bg-abyss-800 transition text-sm text-abyss-100"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end animate-fade-in">
        <div className="max-w-[85%] bg-glow-600 text-abyss-950 px-4 py-2.5 rounded-2xl rounded-br-md text-sm leading-relaxed whitespace-pre-wrap font-medium">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 animate-fade-in">
      <div className="shrink-0 w-8 h-8 rounded-lg bg-abyss-800 text-glow-400 flex items-center justify-center font-semibold text-sm ring-1 ring-glow-500/30 shadow-[0_0_10px_-3px_rgba(34,211,238,0.5)]">
        F
      </div>
      <div className="flex-1 min-w-0">
        {message.pending ? (
          <div className="flex items-center gap-1.5 h-8 text-abyss-400">
            <span className="w-1.5 h-1.5 rounded-full bg-glow-400 animate-pulse-dot" />
            <span
              className="w-1.5 h-1.5 rounded-full bg-glow-400 animate-pulse-dot"
              style={{ animationDelay: "0.2s" }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full bg-glow-400 animate-pulse-dot"
              style={{ animationDelay: "0.4s" }}
            />
          </div>
        ) : (
          <>
            <AnswerBody content={message.content} />
            {message.citations.length > 0 && (
              <CitationsPanel citations={message.citations} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function AnswerBody({ content }: { content: string }) {
  return (
    <div className="prose-chat text-abyss-100 text-[15px]">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}

function CitationsPanel({ citations }: { citations: Citation[] }) {
  const [open, setOpen] = useState(false);
  const top = citations.slice(0, 4);
  const hidden = citations.length - top.length;

  return (
    <div className="mt-4">
      <button
        onClick={() => setOpen((o) => !o)}
        className="text-xs font-medium text-abyss-400 hover:text-glow-400 mb-2 inline-flex items-center gap-1"
      >
        <svg
          width="10"
          height="10"
          viewBox="0 0 12 12"
          className={`transition ${open ? "rotate-90" : ""}`}
        >
          <path
            d="M4 2l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>
        {citations.length} source{citations.length === 1 ? "" : "s"}
      </button>
      {open && (
        <div className="grid sm:grid-cols-2 gap-2">
          {citations.map((c, i) => (
            <a
              key={i}
              href={c.url || "#"}
              target={c.url ? "_blank" : undefined}
              rel="noreferrer"
              className="block p-3 rounded-lg border border-abyss-700 bg-abyss-900 hover:border-glow-500 hover:bg-abyss-800 transition group"
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="text-xs font-semibold text-abyss-50 truncate group-hover:text-glow-300">
                  [{i + 1}] {c.title || "Untitled"}
                </div>
                {typeof c.score === "number" && (
                  <div className="shrink-0 text-[10px] text-abyss-500 font-mono">
                    {c.score.toFixed(2)}
                  </div>
                )}
              </div>
              {c.url && (
                <div className="text-[11px] text-abyss-400 truncate mb-1">
                  {displayUrl(c.url)}
                </div>
              )}
              {c.snippet && (
                <div className="text-xs text-abyss-300 line-clamp-2 leading-relaxed">
                  {c.snippet}
                </div>
              )}
            </a>
          ))}
          {!open && hidden > 0 && (
            <div className="text-xs text-abyss-500 self-center">
              +{hidden} more
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SendIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M2 8L14 2L8 14L7 9L2 8Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function displayUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "") + u.pathname;
  } catch {
    return url;
  }
}

function rid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
