/**
 * Production-like stack for the browser tests (run by Playwright's webServer):
 *   embedded Postgres 17 + migrations + the dev seed · redis-server · standalone Next.js build (NODE_ENV=production,
 *   production-valid env) · nginx with the PRODUCTION site template, TLS on https://localhost.
 * Writes test-results/e2e-stack.json for the specs (DB URL for seeding sessions).
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { applyMigrations } from '../../integration/setup/global-setup';
import { renderSiteTemplate } from '../../support/nginx-template';
import { startWikiMock } from '../../support/wiki-mock';
import { HTTP_PORT, HTTPS_PORT } from './ports';

const ROOT = join(import.meta.dirname, '../../..');
const APP_PORT = 3100;
const PG_PORT = 54331;
const REDIS_PORT = 63791;
/** a made-up Mercado Pago account number for the fake checkout config below */
const E2E_MP_COLLECTOR = '1000000001';
const children: ChildProcess[] = [];

async function main() {
  const standalone = join(ROOT, '.next/standalone');
  if (!existsSync(join(standalone, 'server.js'))) throw new Error('run `npm run build` first');
  // Same layout the Docker image uses: static assets next to the standalone server.
  cpSync(join(ROOT, 'public'), join(standalone, 'public'), { recursive: true });
  cpSync(join(ROOT, '.next/static'), join(standalone, '.next/static'), { recursive: true });

  const tmp = mkdtempSync(join(tmpdir(), 'wf-e2e-'));
  // MEDIA_DIR: written by the app, read by nginx workers (unprivileged) → traversable/readable.
  const mediaDir = join(tmp, 'media');
  mkdirSync(mediaDir, { mode: 0o755 });
  chmodSync(tmp, 0o711);
  // Separate dir: embedded-postgres hands it to the `postgres` user when running as root.
  const pgDir = mkdtempSync(join(tmpdir(), 'wf-e2e-pg-'));
  const pgServer = new EmbeddedPostgres({
    databaseDir: pgDir,
    port: PG_PORT,
    user: 'postgres',
    password: 'postgres',
    persistent: false,
    createPostgresUser: process.getuid?.() === 0,
    onLog: () => {},
    onError: () => {},
  });
  await pgServer.initialise();
  await pgServer.start();
  const admin = new pg.Client({
    connectionString: `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/postgres`,
  });
  await admin.connect();
  await admin.query(`CREATE ROLE wf_migrator LOGIN PASSWORD 'migrator'`);
  await admin.query(`CREATE ROLE wf_app LOGIN PASSWORD 'app' NOINHERIT`);
  await admin.query(`CREATE DATABASE wiskiflix OWNER wf_migrator`);
  await admin.end();
  const su = new pg.Client({
    connectionString: `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/wiskiflix`,
  });
  await su.connect();
  await su.query(
    'REVOKE ALL ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO wf_migrator',
  );
  await su.end();
  const migrator = new pg.Client({
    connectionString: `postgresql://wf_migrator:migrator@127.0.0.1:${PG_PORT}/wiskiflix`,
  });
  await migrator.connect();
  await applyMigrations(migrator);
  await migrator.end();

  children.push(
    spawn(
      'redis-server',
      ['--port', String(REDIS_PORT), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no'],
      { stdio: 'ignore' },
    ),
  );

  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '2',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=DNS:localhost',
      '-keyout',
      join(tmp, 'key.pem'),
      '-out',
      join(tmp, 'cert.pem'),
    ],
    { stdio: 'ignore' },
  );

  const origin = `https://localhost:${HTTPS_PORT}`;
  // Wikidata and Wikipedia stand-in for the catalog lookups (2026-11-15): fictional titles
  const wiki = await startWikiMock();
  const appEnv = {
    PATH: process.env.PATH ?? '',
    NODE_ENV: 'production' as const,
    PORT: String(APP_PORT),
    HOSTNAME: '127.0.0.1',
    NEXT_TELEMETRY_DISABLED: '1',
    APP_ORIGIN: origin,
    DATABASE_URL: `postgresql://wf_app:app@127.0.0.1:${PG_PORT}/wiskiflix`,
    REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
    CSRF_SECRET: 'e2e-csrf-secret-e2e-csrf-secret-e2e-csrf-secret',
    COOKIE_SEAL_KEY: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8',
    // a fixed, obviously-fake 32-byte key built at runtime (production rules require one)
    TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 0x5a).toString('base64url'),
    PERSONAL_DATA_KEY: Buffer.alloc(32, 0x3c).toString('base64url'),
    IP_HASH_SECRET: 'e2e-ip-hash-secret-e2e-ip-hash-secret-e2e-ip-h',
    CLIENT_IP_HEADER: 'x-real-ip',
    // Production rules apply: real-looking (never contacted) Google/Turnstile config.
    GOOGLE_CLIENT_ID: 'e2e-placeholder.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'e2e-placeholder-client-secret',
    TURNSTILE_SITE_KEY: '0x4AAAAAAAe2e-site-key',
    TURNSTILE_SECRET_KEY: '0x4AAAAAAAe2e-secret-key',
    // 2026-12-12: the Pix checkout open on the title pages, so its layout is tested. Obviously
    // fake, built at runtime (no credential-shaped literal in the repo), never contacted: no test
    // presses "Gerar Pix".
    MP_COLLECTOR_ID: E2E_MP_COLLECTOR,
    MP_ACCESS_TOKEN: [['APP', 'USR'].join('_'), '0'.repeat(24), 'e2e', E2E_MP_COLLECTOR].join('-'),
    MP_WEBHOOK_SECRET: Buffer.alloc(24, 0x3c).toString('base64url'),
    MEDIA_DIR: mediaDir,
    WIKI_TEST_ORIGIN: wiki.origin,
    LOG_LEVEL: 'warn',
    // the specs edit the database directly and reload at once: no public-page memory here (the
    // cache itself is covered by tests/unit/public-cache.test.ts and the integration tests)
    // (E2E_PUBLIC_CACHE_SECONDS turns it on to measure: scripts/perf/measure-pages.mjs)
    PUBLIC_CACHE_SECONDS: process.env.E2E_PUBLIC_CACHE_SECONDS ?? '0',
  };
  // R1: the fictional catalogue (scripts/seed-dev.ts) through the real services and media
  // pipeline, so the pages, carousel and dashboard have every state to show.
  execFileSync(
    process.execPath,
    [
      join(ROOT, 'node_modules/tsx/dist/cli.mjs'),
      '--conditions=react-server',
      'scripts/seed-dev.ts',
    ],
    {
      cwd: ROOT,
      env: { ...appEnv, NODE_ENV: 'test', LOG_LEVEL: 'error' },
      stdio: ['ignore', 'ignore', 'inherit'],
      timeout: 240_000,
    },
  );

  const app = spawn(process.execPath, [join(standalone, 'server.js')], {
    env: appEnv,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  children.push(app);

  // The production site template, rendered with test values (see the template's header).
  const snippets = join(tmp, 'snippets');
  mkdirSync(snippets);
  for (const f of ['security-headers.conf', 'media.conf', 'upload.conf', 'tls.conf']) {
    cpSync(join(ROOT, 'docker/nginx/snippets', f), join(snippets, f));
  }
  writeFileSync(join(snippets, 'cloudflare-real-ip.conf'), '# tests: no Cloudflare in front\n');
  writeFileSync(join(snippets, 'origin-pull.conf'), '# tests: no Authenticated Origin Pulls\n');
  const site = renderSiteTemplate({
    WF_SERVER_NAME: 'localhost',
    WF_UPSTREAM: `127.0.0.1:${APP_PORT}`,
    WF_LISTEN_HTTPS: `127.0.0.1:${HTTPS_PORT}`,
    WF_LISTEN_HTTP: `127.0.0.1:${HTTP_PORT}`,
    WF_CERT: join(tmp, 'cert.pem'),
    WF_CERT_KEY: join(tmp, 'key.pem'),
    WF_MEDIA_ROOT: mediaDir,
    WF_SNIPPETS: snippets,
  });
  writeFileSync(join(tmp, 'site.conf'), site);
  const conf = readFileSync(join(ROOT, 'tests/e2e/nginx/nginx.conf.template'), 'utf8')
    .replaceAll('__TMP__', tmp)
    .replaceAll('__MIME__', '/etc/nginx/mime.types')
    .replaceAll('__SITE__', join(tmp, 'site.conf'));
  writeFileSync(join(tmp, 'nginx.conf'), conf);
  const nginx = spawn('nginx', ['-c', join(tmp, 'nginx.conf'), '-p', tmp, '-g', 'daemon off;'], {
    stdio: 'inherit',
  });
  children.push(nginx);

  mkdirSync(join(ROOT, 'test-results'), { recursive: true });
  writeFileSync(
    join(ROOT, 'test-results/e2e-stack.json'),
    JSON.stringify(
      {
        origin,
        adminDatabaseUrl: `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/wiskiflix`,
        appEnv,
      },
      null,
      2,
    ),
  );

  const stop = async () => {
    for (const c of children) c.kill('SIGTERM');
    await pgServer.stop().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
  for (const [name, proc] of [
    ['app', app],
    ['nginx', nginx],
  ] as const) {
    proc.on('exit', (code) => {
      console.error(`[e2e-stack] ${name} exited with ${code}`);
      void stop();
    });
  }
}

await main();
