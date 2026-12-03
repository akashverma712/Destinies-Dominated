import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" makes the build work on any GitHub Pages URL
// (username.github.io/repo-name or a custom domain) without editing anything.
export default defineConfig({
  plugins: [react()],
  base: "./",
});
