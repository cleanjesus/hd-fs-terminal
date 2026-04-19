"use client";

import { useEffect, useRef } from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

type Props = {
  onReady?: (api: TerminalApi) => void;
};

export type TerminalApi = {
  println: (s: string) => void;
  prompt: () => void;
  clear: () => void;
};

/**
 * xterm.js front-end. /v1/fs is a real remote shell that returns stdout/stderr,
 * so we forward nearly every command line raw and only intercept a few things:
 *
 *   help, clear                 — local convenience
 *   cd <path>                   — tracked client-side, prefixed onto remote calls
 *   pwd                         — shows tracked cwd without a round trip
 *   ask "<q>"                   — Gemini RAG via /v1/search
 *   <anything> | ask "<q>"      — runs left side remotely, pipes stdout to Gemini
 *   <anything else>             — sent to the remote shell as-is
 */
export default function Terminal({ onReady }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const bootedRef = useRef(false);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    let disposed = false;
    let cleanup: (() => void) | undefined;

    const setStatus = (s: string) => {
      if (statusRef.current) statusRef.current.textContent = s;
    };
    setStatus("booting terminal…");

    (async () => {
      if (disposed || !hostRef.current) return;
      setStatus("");

      const term = new XTerm({
        cursorBlink: true,
        fontFamily:
          "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        fontSize: 13,
        theme: {
          background: "#0b0d10",
          foreground: "#e6edf3",
          cursor: "#7ee787",
          selectionBackground: "#1f6feb55",
        },
        convertEol: true,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);

      // Fit only after the renderer is initialised. xterm sets that up
      // asynchronously, so we wait a tick before the first fit call.
      const safeFit = () => {
        try {
          if (
            hostRef.current &&
            hostRef.current.clientWidth > 0 &&
            hostRef.current.clientHeight > 0
          ) {
            fit.fit();
          }
        } catch (e) {
          console.error("[terminal] fit failed", e);
        }
      };
      await new Promise((r) => setTimeout(r, 0));
      safeFit();

      const ro = new ResizeObserver(() => safeFit());
      ro.observe(hostRef.current);
      const onWinResize = () => safeFit();
      window.addEventListener("resize", onWinResize);

      // --- shell state ---
      // Remote shell's default cwd is /memory; we start there so `pwd` matches.
      let cwd = "/memory";
      let buffer = "";
      const history: string[] = [];
      let hIdx = -1;
      let busy = false;

      const PROMPT = () =>
        `\x1b[38;5;114mhd\x1b[0m:\x1b[38;5;75m${cwd}\x1b[0m$ `;

      const write = (s: string) => term.write(s);
      const writeln = (s: string) => term.writeln(s);
      const printBlock = (s: string) => {
        if (!s) return;
        const trimmed = s.endsWith("\n") ? s.slice(0, -1) : s;
        for (const line of trimmed.split("\n")) writeln(line);
      };

      // banner
      writeln(
        "\x1b[38;5;114m┌──────────────────────────────────────────────┐\x1b[0m"
      );
      writeln(
        "\x1b[38;5;114m│ hd-fs terminal — knowledge at your prompt    │\x1b[0m"
      );
      writeln(
        "\x1b[38;5;114m└──────────────────────────────────────────────┘\x1b[0m"
      );
      writeln(
        'type \x1b[38;5;222mhelp\x1b[0m for commands. try: \x1b[38;5;222mls\x1b[0m, \x1b[38;5;222mtree\x1b[0m, \x1b[38;5;222mask "what is this corpus about?"\x1b[0m'
      );
      write(PROMPT());

      const redrawLine = () => write("\r\x1b[2K" + PROMPT() + buffer);

      term.onData((data) => {
        if (busy) return;

        for (const ch of data) {
          const code = ch.charCodeAt(0);

          if (ch === "\r") {
            write("\r\n");
            const cmd = buffer.trim();
            buffer = "";
            if (cmd) {
              history.unshift(cmd);
              if (history.length > 200) history.pop();
            }
            hIdx = -1;
            if (cmd) {
              busy = true;
              runCommand(cmd)
                .catch((e) =>
                  writeln(`\x1b[31merror:\x1b[0m ${e?.message ?? e}`)
                )
                .finally(() => {
                  busy = false;
                  write(PROMPT());
                });
            } else {
              write(PROMPT());
            }
          } else if (code === 127) {
            if (buffer.length > 0) {
              buffer = buffer.slice(0, -1);
              write("\b \b");
            }
          } else if (ch === "\x03") {
            buffer = "";
            write("^C");
            write("\r\n" + PROMPT());
          } else if (ch === "\x1b[A") {
            if (history.length && hIdx + 1 < history.length) {
              hIdx++;
              buffer = history[hIdx];
              redrawLine();
            }
          } else if (ch === "\x1b[B") {
            if (hIdx > 0) {
              hIdx--;
              buffer = history[hIdx];
              redrawLine();
            } else {
              hIdx = -1;
              buffer = "";
              redrawLine();
            }
          } else if (code >= 32 && code < 127) {
            buffer += ch;
            write(ch);
          }
        }
      });

      // -------- command runner --------

      async function runCommand(raw: string) {
        // split on the last unquoted pipe to `ask`
        const pipeToAsk = splitAskPipe(raw);
        if (pipeToAsk) {
          const { left, question } = pipeToAsk;
          const leftOut = await runRemote(left);
          await runAsk(question, leftOut.stdout);
          return;
        }

        const [head, ...rest] = tokenize(raw);

        switch (head) {
          case "help":
            return printBlock(
              [
                "commands:",
                "  help                       this help",
                "  clear                      clear the screen",
                "  pwd                        print current path",
                "  cd <path>                  change path",
                "  ls / tree / cat / grep     remote shell (anything goes)",
                '  ask "<question>"           grounded Q&A (Gemini + Human Delta)',
                '  <cmd> | ask "<q>"          pipe command output into Gemini',
                "  sources                    show sources from last command",
              ].join("\n")
            );
          case "clear":
            term.clear();
            return;
          case "pwd":
            return writeln(cwd);
          case "cd": {
            const target = rest[0] ?? "/memory";
            const nextCwd = resolvePath(cwd, target);
            // verify on the server
            const probe = await remoteFetch(`cd ${shellQuote(nextCwd)} && pwd`);
            if (probe.exit_code === 0) {
              cwd = probe.stdout.trim() || nextCwd;
            } else {
              printBlock(probe.stderr || `cd: ${target}: cannot cd`);
            }
            return;
          }
          case "sources":
            return showLastSources();
          case "ask": {
            const q = parseAskQuestion(raw);
            if (!q) {
              writeln(`\x1b[31musage: ask "your question"\x1b[0m`);
              return;
            }
            await runAsk(q);
            return;
          }
          default: {
            const res = await runRemote(raw);
            renderShellResponse(res);
          }
        }
      }

      // keep the most recent shell `sources` array for `sources` command
      let lastSources: Array<{ path?: string; url?: string }> = [];

      async function remoteFetch(cmd: string) {
        const res = await fetch("/api/fs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cmd }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "fs error");
        return data as {
          stdout: string;
          stderr: string;
          exit_code: number;
          truncated?: boolean;
          sources?: Array<{ path?: string; url?: string }>;
        };
      }

      async function runRemote(rawCmd: string) {
        // Prefix with `cd <cwd> &&` so the user's tracked cwd is honoured.
        const full = `cd ${shellQuote(cwd)} && ${rawCmd}`;
        const res = await remoteFetch(full);
        if (Array.isArray(res.sources)) lastSources = res.sources;
        return res;
      }

      function renderShellResponse(res: {
        stdout: string;
        stderr: string;
        exit_code: number;
        truncated?: boolean;
      }) {
        if (res.stdout) printBlock(res.stdout);
        if (res.stderr) {
          for (const line of res.stderr.split("\n")) {
            if (line) writeln(`\x1b[31m${line}\x1b[0m`);
          }
        }
        if (res.truncated) {
          writeln(`\x1b[38;5;244m(output truncated)\x1b[0m`);
        }
      }

      function showLastSources() {
        if (!lastSources.length) {
          writeln("\x1b[38;5;244mno sources yet\x1b[0m");
          return;
        }
        writeln("\x1b[38;5;244msources from last command:\x1b[0m");
        lastSources.forEach((s, i) => {
          writeln(`  [${i + 1}] ${s.url ?? s.path ?? JSON.stringify(s)}`);
        });
      }

      async function runAsk(question: string, pipedContext?: string) {
        writeln("\x1b[38;5;244m…thinking\x1b[0m");
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, pipedContext }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "ask error");
        printBlock(data.answer ?? "(no answer)");
        if (Array.isArray(data.citations) && data.citations.length) {
          writeln("");
          writeln("\x1b[38;5;244msources:\x1b[0m");
          data.citations.forEach(
            (c: { title?: string; url?: string }, i: number) => {
              const title = c.title ?? "untitled";
              const url = c.url ? ` \x1b[38;5;75m${c.url}\x1b[0m` : "";
              writeln(`  [${i + 1}] ${title}${url}`);
            }
          );
        }
      }

      onReady?.({
        println: (s) => printBlock(s),
        prompt: () => write("\r\n" + PROMPT()),
        clear: () => term.clear(),
      });

      cleanup = () => {
        window.removeEventListener("resize", onWinResize);
        ro.disconnect();
        term.dispose();
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [onReady]);

  return (
    <div className="term-host">
      <div
        ref={statusRef}
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#7d8590",
          fontSize: 13,
          pointerEvents: "none",
          zIndex: 1,
        }}
      />
      <div ref={hostRef} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}

// --------------- helpers ---------------

function tokenize(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && line[i] === " ") i++;
    if (i >= line.length) break;
    if (line[i] === '"') {
      i++;
      let s = "";
      while (i < line.length && line[i] !== '"') s += line[i++];
      if (line[i] === '"') i++;
      out.push(s);
    } else {
      let s = "";
      while (i < line.length && line[i] !== " ") s += line[i++];
      out.push(s);
    }
  }
  return out;
}

/** Find a pipe to `ask` — returns the split if present, else null. */
function splitAskPipe(raw: string): { left: string; question: string } | null {
  let inQuotes = false;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '"') inQuotes = !inQuotes;
    else if (raw[i] === "|" && !inQuotes) {
      const right = raw.slice(i + 1).trim();
      if (/^ask(\s|$)/.test(right)) {
        const question = parseAskQuestion(right);
        if (!question) return null;
        return { left: raw.slice(0, i).trim(), question };
      }
    }
  }
  return null;
}

function parseAskQuestion(raw: string): string | null {
  const after = raw.replace(/^\s*ask\s*/, "");
  if (!after) return null;
  if (after.startsWith('"')) {
    const end = after.indexOf('"', 1);
    if (end === -1) return null;
    return after.slice(1, end);
  }
  return after.trim() || null;
}

function resolvePath(cwd: string, p: string): string {
  if (!p) return cwd;
  if (p.startsWith("/")) return normalize(p);
  return normalize(cwd.replace(/\/$/, "") + "/" + p);
}

function normalize(p: string): string {
  const parts: string[] = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return "/" + parts.join("/");
}

function shellQuote(s: string): string {
  // safe enough for our client-built cd targets
  return `'${s.replace(/'/g, "'\\''")}'`;
}
