/**
 * Thin singleton wrapper around the official `humandelta` SDK.
 * API routes import `hd` and call `hd.indexes.*`, `hd.search`, `hd.fs.*`.
 */
import { HumanDelta, type SearchResult } from "humandelta";

if (!process.env.HUMAN_DELTA_API_KEY) {
  console.warn(
    "[humandelta] HUMAN_DELTA_API_KEY is not set. Copy .env.example to .env.local."
  );
}

export const hd = new HumanDelta({
  apiKey: process.env.HUMAN_DELTA_API_KEY ?? "",
  baseUrl: process.env.HUMAN_DELTA_BASE_URL,
});

// Re-export the SDK's search hit type under our legacy name so callsites
// that already reference `SearchHit` keep working without churn.
export type SearchHit = SearchResult;
