(function () {
  'use strict';
  const http = require('node:http');
  const fs = require('node:fs');
  const path = require('node:path');

  const root = path.resolve(__dirname, '..');
  const port = Number(process.env.PORT) || 8080;
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
  };

  function send(res, status, body, type = 'text/plain; charset=utf-8') {
    res.writeHead(status, { 'Content-Type': type });
    res.end(body);
  }

  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (e) {
      send(res, 400, 'Bad request');
      return;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(root, relative);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      send(res, 403, 'Forbidden');
      return;
    }
    fs.stat(filePath, (statError, stat) => {
      if (!statError && stat.isDirectory()) {
        const index = path.join(filePath, 'index.html');
        fs.readFile(index, (readError, data) => {
          if (readError) send(res, 404, 'Not found');
          else send(res, 200, data, types['.html']);
        });
        return;
      }
      fs.readFile(filePath, (readError, data) => {
        if (readError) {
          send(res, 404, 'Not found');
          return;
        }
        const type =
          types[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        send(res, 200, data, type);
      });
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Serving ${root} at http://127.0.0.1:${port}`);
  });
})();
