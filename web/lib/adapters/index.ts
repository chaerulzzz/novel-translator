import type { SiteAdapter } from "./types";
import syosetsuAdapter from "./syosetu";
import kakaopageAdapter from "./kakaopage";

// All registered site adapters. Add new adapters here.
const adapters: SiteAdapter[] = [syosetsuAdapter, kakaopageAdapter];

// Returns the adapter that handles the given URL, or null if unsupported.
export function getAdapter(url: string): SiteAdapter | null {
  return adapters.find((adapter) => adapter.matchUrl(url)) ?? null;
}

// Returns all registered adapters (useful for displaying supported sites in UI).
export function getAllAdapters(): SiteAdapter[] {
  return adapters;
}

export type { SiteAdapter } from "./types";
