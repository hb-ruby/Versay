import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: ["index.html", "dictation-test.html"],
    },
  },
  server: {
    // Lets a cloudflared quick tunnel reach the dev server.
    allowedHosts: [".trycloudflare.com"],
  },
});
