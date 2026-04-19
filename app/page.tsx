"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import Onboarding from "@/components/Onboarding";

const Terminal = dynamic(() => import("@/components/Terminal"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center text-term-muted text-sm">
      loading terminal…
    </div>
  ),
});

export default function Page() {
  const [ready, setReady] = useState(false);

  if (!ready) return <Onboarding onDone={() => setReady(true)} />;

  return (
    <main
      className="w-screen bg-term-bg flex flex-col overflow-hidden"
      style={{ height: "100dvh" }}
    >
      <header className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-term-border text-xs h-10">
        <div className="flex items-center gap-2 text-term-muted">
          <span className="w-2 h-2 rounded-full bg-red-500/70" />
          <span className="w-2 h-2 rounded-full bg-yellow-500/70" />
          <span className="w-2 h-2 rounded-full bg-green-500/70" />
          <span className="ml-2">hd-fs ~ terminal</span>
        </div>
        <button
          onClick={() => setReady(false)}
          className="text-term-muted hover:text-term-cyan"
        >
          ← index another site
        </button>
      </header>
      <div className="flex-1 min-h-0 relative">
        <Terminal />
      </div>
    </main>
  );
}
