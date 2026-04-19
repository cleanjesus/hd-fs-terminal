import { NextRequest, NextResponse } from "next/server";
import { hd } from "@/lib/humandelta";

export const runtime = "nodejs";

// Serialize an SDK IndexJob into a plain JSON payload for the client.
// We explicitly list fields instead of spreading, so SDK-internal methods
// and private fields never leak into the response.
function toJson(job: { id: string; status: string; name: string; source_type: string }) {
  const extras = job as unknown as {
    page_count?: number;
    error_message?: string | null;
  };
  return {
    id: job.id,
    status: job.status,
    name: job.name,
    source_type: job.source_type,
    page_count: extras.page_count,
    error_message: extras.error_message,
  };
}

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "url required" }, { status: 400 });
    }
    const job = await hd.indexes.create(url, { maxPages: 100 });
    return NextResponse.json(toJson(job));
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "unknown error";
    console.error("[/api/index POST]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const job = await hd.indexes.get(id);
    return NextResponse.json(toJson(job));
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "unknown error";
    console.error("[/api/index GET]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
