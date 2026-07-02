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

      // Remove the trigger before page scripts inspect the hash. Some readers
      // use hash state during initialization and can get stuck if they see it.
      const cleanHash = location.hash
        .replace(/_nt_extract/g, "")
        .replace(/^#+$/, "");
      history.replaceState(null, "", location.href.split("#")[0] + cleanHash);
    }
  },
});
