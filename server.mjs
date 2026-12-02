import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createReviewProxy } from './review-backend/local-proxy.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4173);
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ttf': 'font/ttf', '.otf': 'font/otf', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.aac': 'audio/aac', '.webmanifest': 'application/manifest+json' };
export function createFrontendServer({reviewApiTarget = process.env.REVIEW_API_TARGET} = {}) {
 const proxyReview = createReviewProxy(reviewApiTarget);
 return http.createServer(async (request, response) => {
  try {
    if (proxyReview(request, response)) return;
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    let file = path.resolve(root, `.${pathname}`);
    const relative = path.relative(root, file);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(part => part.startsWith('.')) || relative.split(path.sep)[0].toLowerCase() === 'review-backend') {
      response.writeHead(403).end('Forbidden'); return;
    }
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    if (!mime[path.extname(file)]) { response.writeHead(404).end('Not found'); return; }
    const body = await readFile(file);
    if (['.mp4', '.webm'].includes(path.extname(file))) {
      const headers = { 'Content-Type': mime[path.extname(file)], 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store, no-cache, must-revalidate' };
      if (request.headers.range) {
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
        const start = range && range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range?.[2]));
        const end = range && range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        if (!range || (!range[1] && !range[2]) || !Number.isSafeInteger(start) || start > end || start >= body.length) {
          response.writeHead(416, { ...headers, 'Content-Range': `bytes */${body.length}` }).end(); return;
        }
        response.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${body.length}`, 'Content-Length': end - start + 1 });
        response.end(body.subarray(start, end + 1)); return;
      }
      response.writeHead(200, { ...headers, 'Content-Length': body.length }).end(body); return;
    }
    response.writeHead(200, { 'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    response.end(body);
  } catch { response.writeHead(404).end('Not found'); }
 });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
 createFrontendServer().listen(port, '0.0.0.0', () => console.log(`Aurobindo Pharma is running at http://localhost:${port}`));
}
