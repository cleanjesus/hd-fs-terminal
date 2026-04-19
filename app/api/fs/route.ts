import { NextRequest, NextResponse } from "next/server";
import { fsShell } from "@/lib/humandelta";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { cmd } = await req.json();
    if (!cmd || typeof cmd !== "string") {
      return NextResponse.json({ error: "cmd required" }, { status: 400 });
    }
    const res = await fsShell(cmd);
    return NextResponse.json(res);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "unknown error";
    console.error("[/api/fs POST]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
