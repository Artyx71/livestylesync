import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { liveStyleSync } from "livestylesync-vite-plugin";

export default defineConfig({
  plugins: [react(), tailwindcss(), process.env.VITE_LSS_DEMO_OVERLAY !== "0" && liveStyleSync()],
});
