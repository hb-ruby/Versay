import { defineConfig } from "vite";

export default defineConfig({
  server: {
    // Lets a cloudflared quick tunnel reach the dev server.
    allowedHosts: [".trycloudflare.com"],
  },
});
