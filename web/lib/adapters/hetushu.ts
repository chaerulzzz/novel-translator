import type { SiteAdapter, ParsedUrl } from "./types";

// Hetushu scrambles raw DOM order and injects watermark nodes. The browser
// rendered layout contains the correct reading order, so extraction must run
// in the Chrome extension and sort visible blocks by screen position.
const hetushuAdapter: SiteAdapter = {
  name: "hetushu",
  displayName: "Hetushu",
  needsExtension: true,
  sourceLanguage: "zh",

  matchUrl(url: string): boolean {
    try {
      const parsed = new URL(url);
      return (
        /(^|\.)hetushu\.com$/.test(parsed.hostname) ||
        /(^|\.)hetubook\.com$/.test(parsed.hostname)
      );
    } catch {
      return false;
    }
  },

  parseUrl(url: string): ParsedUrl {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/book\/([^/]+)\/([^/?#]+)/);
    if (!match) {
      throw new Error(`Cannot parse Hetushu URL: ${url}`);
    }

    return {
      seriesId: `hetushu.com/book/${match[1]}`,
      chapterId: match[2],
    };
  },
};

export default hetushuAdapter;
