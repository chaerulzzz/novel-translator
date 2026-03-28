// The parsed parts of a novel chapter URL
export interface ParsedUrl {
  seriesId: string;
  chapterId: string;
}

// Every supported novel site implements this interface.
// Adding a new site = writing a new file that implements SiteAdapter.
export interface SiteAdapter {
  name: string;         // internal key, e.g. "syosetu"
  displayName: string;  // human-readable, e.g. "Syosetu (Ncode)"
  needsExtension: boolean;        // false = direct fetch; true = Chrome extension required
  sourceLanguage: "ko" | "ja" | "zh" | "auto";

  // Returns true if this adapter handles the given URL
  matchUrl(url: string): boolean;

  // Extracts seriesId + chapterId from the URL
  parseUrl(url: string): ParsedUrl;

  // Only implemented by direct-fetch adapters (needsExtension === false)
  fetchAndExtract?(url: string): Promise<string>;
}
