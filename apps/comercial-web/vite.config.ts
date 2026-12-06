import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	build: {
		chunkSizeWarningLimit: 900,
		rollupOptions: {
			output: {
				manualChunks: {
					react: ["react", "react-dom", "react-router", "react-redux", "@reduxjs/toolkit"],
					// MUI e MUI X dependem uns dos outros: em chunks separados formavam um ciclo
					// e o app quebrava em producao com "Cannot access ... before initialization".
					mui: ["@mui/material", "@emotion/react", "@emotion/styled", "@mui/x-charts", "@mui/x-date-pickers"],
				},
			},
		},
	},
	server: {
		port: 5174,
		proxy: { "/api": { target: process.env.VITE_API_PROXY ?? "http://localhost:3334", changeOrigin: true } },
	},
});
