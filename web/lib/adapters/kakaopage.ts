import type { SiteAdapter, ParsedUrl } from "./types";

// Handles: https://page.kakao.com/content/{seriesId}/viewer/{chapterId}
// This site requires the Chrome extension because:
// - Content is behind a login wall
// - Text is encrypted and decrypted client-side
// - Text lives inside a Shadow DOM
const kakaopageAdapter: SiteAdapter = {
  name: "kakaopage",
  displayName: "Kakao Page",
  needsExtension: true,
  sourceLanguage: "ko",

  matchUrl(url: string): boolean {
    return url.includes("page.kakao.com");
  },

  parseUrl(url: string): ParsedUrl {
    // URL shape: https://page.kakao.com/content/58985428/viewer/59023377
    const match = url.match(/page\.kakao\.com\/content\/([^/]+)\/viewer\/([^/?]+)/);
    if (!match) {
      throw new Error(`Cannot parse Kakao Page URL: ${url}`);
    }
    return { seriesId: match[1], chapterId: match[2] };
  },

  // No fetchAndExtract — the Chrome extension handles text extraction
};

export default kakaopageAdapter;
