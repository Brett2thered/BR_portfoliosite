import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat, realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../export/', import.meta.url));
const configPath = new URL('../vercel.json', import.meta.url);
const port = Number(process.argv[2] || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf' };

function matchesConditions(rule, request, url) {
  return (rule.has || []).every((condition) => {
    const value = condition.type === 'host' ? request.headers.host?.split(':')[0] : condition.type === 'query' ? url.searchParams.get(condition.key) : request.headers[condition.key?.toLowerCase()];
    if (condition.type === 'host') return value === condition.value;
    return value !== undefined && value !== null && (condition.value === undefined || new RegExp(`^(?:${condition.value})$`, 'i').test(value));
  });
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    const path = decodeURIComponent(url.pathname);
    if (path.includes('\0') || path.includes('\\')) { response.writeHead(400).end(); return; }
    const config = JSON.parse(await readFile(configPath, 'utf8'));
    const headers = {};
    let destination = path;
    for (const rule of config.routes) {
      if (rule.handle === 'filesystem') break;
      const match = new RegExp(rule.src).exec(path);
      if (!match || !matchesConditions(rule, request, url)) continue;
      const interpolate = (value) => value.replace(/\$(\d+)/g, (_, index) => match[Number(index)] || '');
      for (const [key, value] of Object.entries(rule.headers || {})) headers[key] = interpolate(value);
      if (rule.status >= 300 && rule.status < 400 && headers.Location) {
        response.writeHead(rule.status, { ...headers, Location: headers.Location + url.search }).end(); return;
      }
      if (rule.dest) { destination = interpolate(rule.dest); break; }
    }
    let file = resolve(root, '.' + destination);
    if (file !== resolve(root) && !file.startsWith(root)) { response.writeHead(403).end(); return; }
    let info = await stat(file);
    if (info.isDirectory()) {
      if (!path.endsWith('/')) { response.writeHead(308, { Location: path + '/' + url.search }).end(); return; }
      file = resolve(file, 'index.html'); info = await stat(file);
    }
    const actual = await realpath(file);
    if (!actual.startsWith(resolve(root) + sep)) { response.writeHead(403).end(); return; }
    if (!info.isFile()) { response.writeHead(404).end(); return; }
    const contentType = headers['Content-Type'] || types[extname(file).toLowerCase()] || 'application/octet-stream';
    const baseHeaders = { 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', ...headers };
    let start = 0, end = info.size - 1, status = 200;
    if (request.headers.range) {
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
      if (range) {
        if (!range[1] && range[2]) start = Math.max(0, info.size - Number(range[2]));
        else { start = Number(range[1]); if (range[2]) end = Math.min(Number(range[2]), end); }
      }
      if (!range || (!range[1] && !range[2]) || start > end || start >= info.size) { response.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end(); return; }
      status = 206; baseHeaders['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    }
    response.writeHead(status, { ...baseHeaders, 'Content-Length': Math.max(0, end - start + 1) });
    if (request.method === 'HEAD' || !info.size) { response.end(); return; }
    const stream = createReadStream(file, { start, end });
    stream.on('error', () => response.destroy());
    response.on('close', () => stream.destroy());
    stream.pipe(response);
  } catch (error) {
    const status = ['ENOENT', 'ENOTDIR'].includes(error.code) ? 404 : error instanceof URIError ? 400 : 500;
    if (status === 500) console.error(error);
    if (!response.headersSent) response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(status === 404 ? 'Not found' : 'Request failed');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${port}/ (Vercel routing + static Markdown)`));
