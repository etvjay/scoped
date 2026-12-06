#!/usr/bin/env node
// A tiny static file server for checking a built site locally.
//   node serve.mjs <dir> [port]      (port 0 or omitted: pick a free one; prints the URL)
// Serves index.html for directories, sensible content types, no caching, and 404 for anything missing.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain", ".md": "text/markdown", ".mp4": "video/mp4", ".wasm": "application/wasm" };
export async function serve(dir, port = 0) {
  const root = resolve(dir);
  const srv = createServer(async (req, res) => {
    try {
      let p = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
      let f = join(root, p);
      if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
      if ((await stat(f).catch(() => null))?.isDirectory()) f = join(f, "index.html");
      const b = await readFile(f);
      res.writeHead(200, { "content-type": T[extname(f)] ?? "application/octet-stream", "cache-control": "no-store" }); res.end(b);
    } catch { res.writeHead(404); res.end("not found"); }
  });
  await new Promise((r) => srv.listen(port, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => srv.close(r)) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { url } = await serve(process.argv[2] ?? ".", Number(process.argv[3] ?? 0));
  console.log(url);
}
