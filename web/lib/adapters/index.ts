import type { SiteAdapter } from "./types";
import syosetsuAdapter from "./syosetu";
import kakaopageAdapter from "./kakaopage";
import hetushuAdapter from "./hetushu";
import genericAdapter from "./generic";

// All registered site adapters. Add new adapters here.
// Generic adapter MUST be last — it matches any URL as a fallback.
const adapters: SiteAdapter[] = [
  syosetsuAdapter,
  kakaopageAdapter,
  hetushuAdapter,
  genericAdapter,
];

// Returns the adapter that handles the given URL, or null if unsupported.
export function getAdapter(url: string): SiteAdapter | null {
  return adapters.find((adapter) => adapter.matchUrl(url)) ?? null;
}

// Returns all registered adapters (useful for displaying supported sites in UI).
export function getAllAdapters(): SiteAdapter[] {
  return adapters;
}

export type { SiteAdapter } from "./types";
