/**
 * Every shell script in the repository is executable as committed (2026-11-03): the server runs
 * them straight from the checkout (server-setup.sh calls firewall.sh, the systemd units run
 * backup.sh, firewall.sh and cloudflare-ips.sh), and deploy.sh refuses a checkout with local
 * changes, so a `chmod +x` on the server is not an option.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../..');

function trackedScripts(): { mode: string; path: string }[] {
  const out = execFileSync('git', ['ls-files', '-s', '--', '*.sh'], { encoding: 'utf8' });
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      return { mode: meta!.split(' ')[0]!, path: path! };
    });
}

describe('shell scripts', () => {
  it('are committed with the executable bit (mode 100755)', () => {
    const scripts = trackedScripts();
    expect(scripts.length).toBeGreaterThan(5);
    expect(scripts.filter((s) => s.mode !== '100755').map((s) => s.path)).toEqual([]);
  });
});

describe('deploy.sh and the nginx template (2026-11-11)', () => {
  it('restarts nginx so a changed site template is rendered again (a reload kept the old one)', () => {
    const sh = readFileSync(join(ROOT, 'scripts/ops/deploy.sh'), 'utf8');
    expect(sh).toMatch(/^"\$\{COMPOSE\[@\]\}" restart nginx$/m);
    expect(sh).not.toMatch(/nginx -s reload/);
    expect(sh).toMatch(/die "nginx did not come back/);
  });
});

describe('slow-pages.sh (2026-12-19)', () => {
  it('groups nginx log lines by route and prints p50/p95/max and the app share, without static files or streams', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wf-slow-'));
    copyFileSync(join(ROOT, 'scripts/ops/slow-pages.sh'), join(dir, 'slow-pages.sh'));
    const line = (u: string, rt: number, urt: string, s = 200, m = 'GET') =>
      JSON.stringify({ t: 'x', m, u, s, b: 2048, rt, urt, id: 'r', cf: '' });
    const log = [
      line('/', 0.05, '0.048'),
      line('/', 0.3, '0.08'),
      line('/filmes/a-noite', 0.04, '0.038'),
      line('/filmes/outro', 1.2, '1.1, 0.002', 502),
      line('/media/0123456789abcdef0123456789abcdef-480.avif', 0.001, '-'),
      line('/api/v1/orders/abc/events', 600, '600'),
      line(
        '/api/v1/campaigns/0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b/contributions',
        0.2,
        '0.2',
        201,
        'POST',
      ),
    ].join('\n');
    writeFileSync(join(dir, 'log.jsonl'), `${log}\n`);
    writeFileSync(join(dir, 'compose.sh'), `#!/bin/sh\ncat "${join(dir, 'log.jsonl')}"\n`);
    chmodSync(join(dir, 'compose.sh'), 0o755);
    chmodSync(join(dir, 'slow-pages.sh'), 0o755);
    const out = execFileSync(join(dir, 'slow-pages.sh'), ['7d'], { encoding: 'utf8' });
    const rows = out.trim().split('\n');
    expect(rows[0]).toMatch(/^route\s+requests\s+5xx\s+p50\s+p95\s+max\s+p95 app\s+avg KB$/);
    expect(rows[1]).toMatch(/^GET \/filmes\/\[slug\]\s+2\s+1\s+40\s+1200\s+1200\s+1102\s+2$/);
    expect(rows[2]).toMatch(/^GET \/\s+2\s+0\s+50\s+300\s+300\s+80\s+2$/);
    expect(rows[3]).toMatch(/^POST \/api\/v1\/campaigns\/\[id\]\/contributions\s+1\s+0\s+200/);
    expect(out).not.toMatch(/media|events/);
    expect(() => execFileSync(join(dir, 'slow-pages.sh'), ['yesterday'])).toThrow();
  });
});
