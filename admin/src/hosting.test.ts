import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const admin = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(join(admin, rel), 'utf8');
const API_ORIGIN = 'https://bagicha-api.onrender.com';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx|css)$/.test(name) ? [path] : [];
  });
}

describe('hosting', () => {
  const headers = (): Record<string, string> => {
    const config = JSON.parse(read('vercel.json')) as { headers: Array<{ headers: Array<{ key: string; value: string }> }> };
    return Object.fromEntries(config.headers.flatMap((h) => h.headers).map((h) => [h.key, h.value]));
  };

  it('refuses to be framed and only talks to the Budtale API', () => {
    const csp = headers()['Content-Security-Policy'] ?? '';
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain(`connect-src 'self' ${API_ORIGIN}`);
    expect(csp).toContain("default-src 'self'");
  });

  it('asks search engines to stay away', () => {
    expect(headers()['X-Robots-Tag']).toBe('noindex, nofollow');
    expect(read('index.html')).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  });

  it('builds against the live API', () => {
    expect(existsSync(join(admin, '.env.production'))).toBe(true);
    expect(read('.env.production')).toContain(`VITE_API_URL=${API_ORIGIN}/api/v1`);
  });

  it('shares no code with the gardeners app', () => {
    const offenders = sourceFiles(join(admin, 'src'))
      .filter((file) => !file.endsWith('hosting.test.ts'))
      .filter((file) => /from ['"](\.\.\/)+web\/|\/web\/src\//.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
