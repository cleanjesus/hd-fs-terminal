"use client";

import { useState } from "react";
import Onboarding from "@/components/Onboarding";
import Chat from "@/components/Chat";

type Source = { url: string; label: string };

export default function Page() {
  const [source, setSource] = useState<Source | null>(null);

  if (!source) {
    return <Onboarding onDone={(meta) => setSource(meta)} />;
  }

  return (
    <Chat
      sourceLabel={source.label}
      sourceUrl={source.url}
      onReset={() => setSource(null)}
    />
  );
}
