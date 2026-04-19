import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { search, SearchHit } from "@/lib/humandelta";

export const runtime = "nodejs";

// Default to gemini-2.5-flash — current stable flash tier with a real free quota.
// The user can override in .env.local via GEMINI_MODEL.
const MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

/**
 * /api/ask — grounded Q&A.
 *
 *   ask "question"              -> /v1/search + Gemini
 *   <cmd> | ask "question"      -> piped stdout + Gemini
 *
 * Falls back to printing raw search hits if the key is missing or Gemini errors
 * (rate limit, quota, 5xx, etc.) so the shell always returns something useful.
 */
export async function POST(req: NextRequest) {
  try {
    const { question, pipedContext } = await req.json();
    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "question required" },
        { status: 400 }
      );
    }

    let context = "";
    const citations: Array<{
      title?: string;
      url?: string;
      snippet?: string;
      score?: number;
    }> = [];
    let rawHits: SearchHit[] = [];

    if (typeof pipedContext === "string" && pipedContext.trim()) {
      context = pipedContext.slice(0, 16_000);
    } else {
      const hits = await search(question, { limit: 6 });
      rawHits = hits.results ?? [];
      context = rawHits
        .map((h, i) => {
          const title = h.page_title ?? "untitled";
          const url = h.source_url ?? "";
          const snippet = (h.text ?? "").replace(/\s+/g, " ").slice(0, 240);
          citations.push({
            title: h.page_title,
            url: h.source_url,
            snippet,
            score: typeof h.score === "number" ? h.score : undefined,
          });
          const header = url ? `${title} (${url})` : title;
          return `[${i + 1}] ${header}\n${h.text ?? ""}`;
        })
        .join("\n\n---\n\n")
        .slice(0, 16_000);
    }

    const rawPreview = () =>
      rawHits.length
        ? rawHits
            .map((h, i) => {
              const title = h.page_title ?? "untitled";
              const url = h.source_url ?? "";
              const score =
                typeof h.score === "number" ? ` · ${h.score.toFixed(3)}` : "";
              const body = (h.text ?? "").replace(/\s+/g, " ").slice(0, 300);
              return `[${i + 1}] ${title}${score}\n    ${url}\n    ${body}…`;
            })
            .join("\n\n")
        : context.slice(0, 2000);

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({
        answer:
          "(GEMINI_API_KEY not set — showing raw search results. Add a key in .env.local to get a synthesized answer.)\n\n" +
          rawPreview(),
        citations,
      });
    }

    try {
      // The new SDK: https://ai.google.dev/gemini-api/docs/quickstart
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

      const systemInstruction =
        "You are a grounded assistant. Answer ONLY using the provided context. " +
        "If the context does not contain the answer, say so plainly. " +
        "Cite sources inline as [1], [2], etc. Keep answers tight.";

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
