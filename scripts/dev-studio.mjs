import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { resolveForwardedHost } from './origin-helper.mjs';

const PUBLIC_PORT = Number(process.env.PORT || 3000);
const STUDIO_PORT = Number(process.env.REMOTION_INTERNAL_PORT || 3001);
const STUDIO_HOST = '127.0.0.1';
const REMOTION_BIN = path.resolve('my-video/node_modules/.bin/remotion');

let activeChild = null;
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (activeChild && !activeChild.killed) {
    activeChild.kill('SIGTERM');
  }
  proxyServer.close(() => {
    process.exit(code);
  });
  setTimeout(() => process.exit(code), 1500).unref();
}

function launchRemotionStudio() {
  if (shuttingDown) return;
  const studioChild = spawn(
    'npm',
    ['--prefix', 'my-video', 'run', 'dev', '--', '--port', String(STUDIO_PORT), '--no-open', '--force-new'],
    {
      stdio: 'inherit',
      env: process.env,
    },
  );
  activeChild = studioChild;
  studioChild.on('exit', (code) => {
    if (!shuttingDown) {
      shutdown(code ?? 1);
    }
  });
}

function startWithSelfHeal() {
  if (fs.existsSync(REMOTION_BIN)) {
    launchRemotionStudio();
    return;
  }
  console.log('my-video dependencies missing after cold start — installing before launching Remotion Studio...');
  const installChild = spawn(
    'npm',
    ['--prefix', 'my-video', 'install', '--no-audit', '--no-fund'],
    {
      stdio: 'inherit',
      env: process.env,
    },
  );
  activeChild = installChild;
  installChild.on('exit', (code) => {
    if (shuttingDown) return;
    if (code === 0) {
      launchRemotionStudio();
    } else {
      console.error(`Failed to install my-video dependencies (exit code ${code})`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

function buildForwardedHeaders(reqHeaders) {
  const headers = { ...reqHeaders };
  const resolvedHost = resolveForwardedHost(reqHeaders);
  if (resolvedHost) {
    headers.host = resolvedHost;
  }
  return headers;
}

function forwardHttp(req, res, attempt = 0) {
  const headers = buildForwardedHeaders(req.headers);

  const proxyReq = http.request(
    {
      hostname: STUDIO_HOST,
      port: STUDIO_PORT,
      path: req.url,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      if (proxyRes.headers['content-type']?.includes('text/event-stream')) {
        res.flushHeaders();
      }
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', (err) => {
    // While Remotion Studio is booting (or installing on cold start), retry cleanly
    if (err.code === 'ECONNREFUSED' && attempt < 160 && !req.destroyed && req.method === 'GET') {
      setTimeout(() => forwardHttp(req, res, attempt + 1), 250);
      return;
    }
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'application/json' });
    }
    if (!res.writableEnded) {
      res.end(JSON.stringify({ err: `Remotion Studio proxy error: ${err.message}` }));
    }
  });

  res.on('close', () => {
    if (!res.writableEnded) {
      proxyReq.destroy();
    }
  });

  req.pipe(proxyReq);
}

const proxyServer = http.createServer((req, res) => {
  forwardHttp(req, res);
});

proxyServer.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(STUDIO_PORT, STUDIO_HOST, () => {
    const headers = buildForwardedHeaders(req.headers);
    const headerLines = Object.entries(headers).flatMap(([k, v]) =>
      Array.isArray(v) ? v.map((val) => `${k}: ${val}`) : v !== undefined ? [`${k}: ${v}`] : [],
    );
    const requestHead = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headerLines.join('\r\n')}\r\n\r\n`;
    upstream.write(requestHead);
    if (head && head.length > 0) {
      upstream.write(head);
    }
    upstream.pipe(socket);
    socket.pipe(upstream);
  });

  upstream.on('error', () => {
    socket.destroy();
  });
  socket.on('error', () => {
    upstream.destroy();
  });
});

proxyServer.listen(PUBLIC_PORT, '0.0.0.0', () => {
  console.log(`Remotion Studio proxy listening on http://localhost:${PUBLIC_PORT} -> http://${STUDIO_HOST}:${STUDIO_PORT}`);
  startWithSelfHeal();
});
