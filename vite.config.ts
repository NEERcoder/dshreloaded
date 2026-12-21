import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const FIREBASE_SW = "firebase-messaging-sw.js";

function firebaseServiceWorkerEnv(env: Record<string, string>, isBuild: boolean): Plugin {
  const render = (source: string) =>
    source.replace(/__VITE_FIREBASE_([A-Z_]+)__/g, (_match, name: string) =>
      JSON.stringify(env[`VITE_FIREBASE_${name}`] ?? ""),
    );
  const sourcePath = resolve(process.cwd(), "public", FIREBASE_SW);
  const outPath = resolve(process.cwd(), "dist", FIREBASE_SW);

  return {
    name: "firebase-service-worker-env",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? "").split("?")[0] !== `/${FIREBASE_SW}`) return next();
        res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(render(readFileSync(sourcePath, "utf8")));
      });
    },
    closeBundle() {
      if (isBuild) writeFileSync(outPath, render(readFileSync(sourcePath, "utf8")));
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react(), firebaseServiceWorkerEnv(env, command === "build")],
    server: {
      host: "127.0.0.1",
      // Loopback + the cloud preview proxy domains.
      allowedHosts: ["localhost"].concat([".vercel.run", ".mlaiworld.com"]),
    },
    esbuild: command === "build" ? { drop: ["console", "debugger"] } : {},
    build: {
      target: "es2020",
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ["react", "react-dom"],
          },
        },
      },
    },
  };
});
