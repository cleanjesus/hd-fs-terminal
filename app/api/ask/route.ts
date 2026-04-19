import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { hd, type SearchHit } from "@/lib/humandelta";

export const runtime = "nodejs";

// gemini-2.5-flash is the current stable flash tier with a real free quota.
// Override in .env.local via GEMINI_MODEL.
const MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

const TOP_K = 6;
// We over-fetch so we can filter by origin and still have a healthy pool.
const SEARCH_POOL = 18;

/**
 * POST /api/ask — grounded Q&A against the org's Human Delta corpus.
 *
 * Body: { question: string, sourceUrl?: string }
 *
 * The SDK's search call is org-scoped (no per-index filter), so when a
 * sourceUrl is provided we pull a larger pool and keep only hits whose
 * source_url lives under the same origin. If filtering empties the pool
 * we fall back to the unfiltered hits rather than show nothing.
 */
export async function POST(req: NextRequest) {
  try {
    const { question, sourceUrl } = await req.json();
    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "question required" },
        { status: 400 }
      );
    }

    const pool = await hd.search(question, SEARCH_POOL);
    const hits = scopeToOrigin(pool, sourceUrl).slice(0, TOP_K);

    const citations = hits.map((h) => ({
      title: h.page_title ?? undefined,
      url: h.source_url,
      snippet: (h.text ?? "").replace(/\s+/g, " ").slice(0, 240),
      score: typeof h.score === "number" ? h.score : undefined,
    }));

    const context = hits
      .map((h, i) => {
        const title = h.page_title ?? "untitled";
        const url = h.source_url ?? "";
        const header = url ? `${title} (${url})` : title;
        return `[${i + 1}] ${header}\n${h.text ?? ""}`;
      })
      .join("\n\n---\n\n")
      .slice(0, 16_000);

    const rawPreview = () =>
      hits.length
        ? hits
            .map((h, i) => {
              const title = h.page_title ?? "untitled";
              const url = h.source_url ?? "";
              const score =
                typeof h.score === "number" ? ` · ${h.score.toFixed(3)}` : "";
              const body = (h.text ?? "").replace(/\s+/g, " ").slice(0, 300);
              return `[${i + 1}] ${title}${score}\n    ${url}\n    ${body}…`;
            })
            .join("\n\n")
        : "(no matching chunks in the indexed corpus)";

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({
        answer:
          "(GEMINI_API_KEY not set — showing raw search results. Add a key in .env.local to get a synthesized answer.)\n\n" +
          rawPreview(),
        citations,
      });
    }

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

      const systemInstruction =
        "You are a grounded onboarding assistant. Answer ONLY using the provided context. " +
        "If the context does not contain the answer, say so plainly — never fabricate. " +
        "Cite sources inline as [1], [2], etc. Keep answers tight and skimmable; " +
        "prefer short paragraphs or bullet lists over walls of text.";

      const result = await ai.models.generateContent({
        model: MODEL,
        contents: `CONTEXT:\n${context || "(empty)"}\n\nQUESTION: ${question}`,
        config: {
          systemInstruction,
          temperature: 0.2,
          maxOutputTokens: 1024,
        },
      });

      const answer = (result.text ?? "").trim() || "(no answer)";
      return NextResponse.json({ answer, citations });
    } catch (llmErr: unknown) {
      const raw = llmErr instanceof Error ? llmErr.message : String(llmErr);
      const short =
        /429/.test(raw) || /quota/i.test(raw)
          ? `Gemini rate-limited on model "${MODEL}" — falling back to raw search results.`
          : `Gemini error — falling back to raw search results. (${raw.slice(0, 160)})`;
      console.error("[/api/ask] LLM fallback:", raw);
      return NextResponse.json({
        answer: `(${short})\n\n${rawPreview()}`,
        citations,
      });
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "unknown error";
    console.error("[/api/ask POST]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function scopeToOrigin(hits: SearchHit[], sourceUrl: unknown): SearchHit[] {
  if (typeof sourceUrl !== "string" || !sourceUrl.trim()) return hits;
  let origin: string;
  try {
    origin = new URL(sourceUrl).origin;
  } catch {
    return hits;
  }
  const scoped = hits.filter((h) => {
    if (!h.source_url) return false;
    try {
      return new URL(h.source_url).origin === origin;
    } catch {
      return false;
    }
  });
  return scoped.length > 0 ? scoped : hits;
}
