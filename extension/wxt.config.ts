import { defineConfig } from "wxt";

export default defineConfig({
  extensionApi: "chrome",
  manifest: {
    name: "Novel Translator",
    description: "Extracts chapter text from Kakao Page and other novel sites, sending it to the local Novel Translator app.",
    version: "1.0.0",
    permissions: ["activeTab", "storage"],
    host_permissions: ["http://localhost:3000/*", "http://*/*", "https://*/*"],
  },
});
