// Bundles the game into one self-contained HTML page (used for the Claude artifact preview).
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("artifact/dist", { recursive: true });
await build({
  entryPoints: ["artifact/entry.tsx"],
  bundle: true,
  minify: true,
  format: "iife",
  jsx: "automatic",
  outdir: "artifact/build",
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_ADSENSE_CLIENT": '""',
    "process.env.NEXT_PUBLIC_ADSENSE_SLOT": '""',
  },
  logLevel: "warning",
});
const js = readFileSync("artifact/build/entry.js", "utf8").replace(/<\/script/gi, "<\\/script");
const css = readFileSync("artifact/build/entry.css", "utf8");
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Who's at the Table?</title>
<meta name="claude:search" content="A party voice game for friends around one screen. A cartoon guest walks through a door and sits at a cafe table; the team reads the guest's line in their accent and the computer judges how much it understood. Six guests from around the world, three tries each, warm night-time cafe look.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&family=Nunito:wght@400;700;800&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;
writeFileSync("artifact/dist/index.html", html);
console.log("artifact/dist/index.html", (html.length / 1024).toFixed(0), "KB");
