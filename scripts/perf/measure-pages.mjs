#!/usr/bin/env node
/**
 * Page timings and database work per page (2026-12-19, "faster pages"), on the browser-test stack
 * (`npx tsx tests/e2e/support/stack.ts`, after `npm run build`), straight to its app (port 3100,
 * plain http on loopback; nginx is left out): for every public page, the median
 * and p95 time of `runs` requests in a row, the page size, and the database transactions each
 * request cost. Local stacks only. With the public cache on (E2E_PUBLIC_CACHE_SECONDS=5 when
 * starting the stack), the database column shows one refill spread over the runs.
 *
 *   node scripts/perf/measure-pages.mjs http://127.0.0.1:3100 \
 *     postgresql://postgres:postgres@127.0.0.1:54331/wiskiflix 5 before
 *
 * Writes test-results/perf/measure-<label>.json next to the table it prints.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import pg from 'pg';

const [origin, dbUrl, runsArg = '8', label = 'run'] = process.argv.slice(2);
if (!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin ?? '') || !dbUrl) {
  throw new Error(
    'usage: measure-pages.mjs http://127.0.0.1:3100 <admin database URL> [runs] [label] (local app only)',
  );
}
const runs = Number(runsArg);
const c = new pg.Client({ connectionString: dbUrl });
await c.connect();

const one = async (sql) => (await c.query(sql)).rows[0];
const live = `status NOT IN ('DRAFT', 'ARCHIVED')`;
const movie = await one(
  `SELECT slug FROM "CatalogItem" WHERE kind = 'MOVIE' AND status = 'ACTIVE' ORDER BY slot NULLS LAST LIMIT 1`,
);
const series = await one(
  `SELECT slug FROM "CatalogItem" WHERE kind = 'SERIES' AND ${live} LIMIT 1`,
);
const franchise = await one(
  `SELECT slug FROM "CatalogItem" WHERE kind = 'FRANCHISE' AND ${live} LIMIT 1`,
);
const user = await one(
  `SELECT username FROM "User" WHERE username IS NOT NULL AND status = 'ACTIVE' LIMIT 1`,
);
const paths = [
  '/',
  '/fila',
  '/cronograma',
  movie && `/filmes/${movie.slug}`,
  '/series',
  series && `/series/${series.slug}`,
  '/franquias',
  franchise && `/franquias/${franchise.slug}`,
  '/animes',
  '/assistidos',
  '/avaliacoes',
  '/apoiadores',
  '/ranking',
  '/emblemas',
  '/oscar',
  '/aniversarios',
  '/sugestoes',
  '/links',
  '/guias/dark',
  '/jogos',
  '/bingo',
  '/roleta',
  user && `/u/${user.username}`,
  '/media-kit',
  '/contato',
  '/privacidade',
  '/perfil',
].filter(Boolean);

const agent = new http.Agent({ keepAlive: true });
function get(p) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    let bytes = 0;
    http
      .get(
        origin + p,
        { agent, headers: { 'accept-encoding': 'gzip', 'x-real-ip': '127.0.0.1' } },
        (r) => {
          r.on('data', (d) => (bytes += d.length));
          r.on('end', () => resolve({ status: r.statusCode, ms: performance.now() - t0, bytes }));
        },
      )
      .on('error', reject);
  });
}
const xacts = async () =>
  Number(
    (await one(`SELECT xact_commit FROM pg_stat_database WHERE datname = current_database()`))
      .xact_commit,
  );
// Postgres publishes a connection's counters up to ~10 s after it goes idle: wait them out
const settle = () => new Promise((r) => setTimeout(r, 11_000));
const pct = (a, f) =>
  [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))];

const rows = [];
for (const p of paths) {
  await get(p); // warm up
  await settle();
  const before = await xacts();
  const times = [];
  let last = { status: 0, bytes: 0 };
  for (let i = 0; i < runs; i++) {
    last = await get(p);
    times.push(last.ms);
  }
  await settle();
  const after = await xacts();
  rows.push({
    path: p.replace(/^\/(filmes|series|franquias|u)\/.+/, '/$1/[x]'),
    status: last.status,
    p50: Math.round(pct(times, 0.5)),
    p95: Math.round(pct(times, 0.95)),
    kb: Math.round(last.bytes / 1024),
    dbPerRequest: Math.max(0, Math.round((after - before - 1) / runs)), // − our own xacts query
  });
}
rows.sort((a, b) => b.p50 - a.p50);
console.log(`# ${label}`);
console.table(rows);
mkdirSync('test-results/perf', { recursive: true });
writeFileSync(`test-results/perf/measure-${label}.json`, JSON.stringify(rows, null, 1));
await c.end();
agent.destroy();
