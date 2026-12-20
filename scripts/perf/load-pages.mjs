#!/usr/bin/env node
/**
 * A burst of visitors (2026-12-19, "faster pages"): C visitors at once request the same pages for
 * S seconds; prints requests per second and the p50/p95 time per page. Use it on the browser-test
 * stack (local), never on the live site. Point it at the app itself (port 3100), not nginx, whose
 * rate limits would answer most of a burst from one address.
 *
 *   node scripts/perf/load-pages.mjs http://127.0.0.1:3100 20 10 / /fila /cronograma
 */
import http from 'node:http';
import https from 'node:https';

const [origin, cArg = '20', sArg = '10', ...paths] = process.argv.slice(2);
if (!origin || /wiski\.fun/.test(origin)) throw new Error('local stacks only');
const concurrency = Number(cArg);
const seconds = Number(sArg);
const lib = origin.startsWith('https:') ? https : http;
const agent = new lib.Agent({
  keepAlive: true,
  maxSockets: concurrency,
  rejectUnauthorized: false,
});

const get = (p) =>
  new Promise((resolve) => {
    const t0 = performance.now();
    lib
      .get(
        origin + p,
        { agent, headers: { 'accept-encoding': 'gzip', 'x-real-ip': '127.0.0.1' } },
        (r) => {
          r.resume();
          r.on('end', () => resolve({ ok: r.statusCode === 200, ms: performance.now() - t0 }));
        },
      )
      .on('error', () => resolve({ ok: false, ms: performance.now() - t0 }));
  });

const q = (a, f) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))];
for (const p of paths.length ? paths : ['/']) {
  const times = [];
  let errors = 0;
  const end = Date.now() + seconds * 1000;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (Date.now() < end) {
        const r = await get(p);
        if (r.ok) times.push(r.ms);
        else errors += 1;
      }
    }),
  );
  console.log(
    `${p.padEnd(34)} ${String(Math.round(times.length / seconds)).padStart(5)} req/s  p50 ${String(Math.round(q(times, 0.5))).padStart(5)} ms  p95 ${String(Math.round(q(times, 0.95))).padStart(5)} ms  errors ${errors}`,
  );
}
agent.destroy();
