const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const feed = url.pathname.match(/^\/api\/feed\/(mien-nam-xsmn|mien-trung-xsmt|mien-bac-xsmb)\.rss$/);
  if (feed) {
    try {
      const r = await fetch('https://xskt.com.vn/rss-feed/' + feed[1] + '.rss', { headers: { 'User-Agent': 'Mozilla/5.0 (xode)' } });
      res.writeHead(r.status, { 'Content-Type': 'text/xml; charset=utf-8' });
      res.end(await r.text());
    } catch (e) { res.writeHead(502); res.end(String(e)); }
    return;
  }
  const file = path.join(PUB, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
  if (!file.startsWith(PUB) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(process.env.PORT || 8088, () => console.log('http://localhost:' + (process.env.PORT || 8088)));
