import { defineConfig } from "wxt";

export default defineConfig({
  extensionApi: "chrome",
  manifest: {
    name: "Novel Translator",
    description: "Extracts chapter text from Kakao Page and sends it to the local Novel Translator app.",
    version: "1.0.0",
    permissions: ["activeTab"],
    host_permissions: ["http://localhost:3000/*"],
  },
});
