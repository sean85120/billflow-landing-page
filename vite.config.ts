import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const contact = loadEnv(mode, process.cwd()).VITE_CONTACT_URL ?? "";
  if (!contact || contact.includes("example.com")) {
    console.warn("VITE_CONTACT_URL is still the placeholder. Set it before going live.");
  }
  return { base: "./", build: { assetsInlineLimit: 0 } };
});
