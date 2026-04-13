import { defineContentScript } from "wxt/utils/define-content-script";

// Runs at document_start (before any page scripts) to capture the #_nt_extract
// hash before Cloudflare or other services can strip it via history.replaceState.
// Stores a flag in sessionStorage for the main generic.content.ts to read.

export default defineContentScript({
  matches: ["*://*/*"],
  excludeMatches: ["*://page.kakao.com/*"],
  runAt: "document_start",

  main() {
    if (location.hash.includes("_nt_extract")) {
      sessionStorage.setItem("_nt_extract", "1");
    }
  },
});
