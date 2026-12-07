import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BagichaLogo } from './BagichaLogo';

const repo = resolve(__dirname, '../../..');
const read = (rel: string) => readFileSync(join(repo, rel), 'utf8');

function htmlPages(dir: string): string[] {
  return readdirSync(join(repo, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (name === 'app-updates' || name === 'fonts') return [];
    if (statSync(join(repo, rel)).isDirectory()) return htmlPages(rel);
    return name.endsWith('.html') ? [rel] : [];
  });
}

/** One app icon everywhere (owner's pick, 2026-12-07): the Stitch drop artwork in docs/brand. */
describe('the Budtale icon', () => {
  it('the in-app logo is the app icon artwork', () => {
    render(<BagichaLogo size={72} />);
    const logo = screen.getByRole('img', { name: /budtale logo/i });
    expect(logo.getAttribute('src')).toMatch(/budtale-icon/);
    expect(logo).toHaveAttribute('width', '72');
  });

  it('every page of the app and the site uses the same favicon and touch icon', () => {
    const pages = ['web/index.html', ...htmlPages('site')];
    for (const page of pages) {
      const html = read(page);
      expect(html, page).not.toContain('favicon.svg');
      expect(html, page).toContain('/favicon-32.png');
    }
    for (const file of ['favicon-32.png', 'favicon-192.png', 'apple-touch-icon.png']) {
      expect(existsSync(join(repo, 'web/public', file)), file).toBe(true);
      expect(read(`web/public/${file}`)).toBe(read(`site/${file}`));
    }
  });

  it('the Android launch splash shows the launcher artwork', () => {
    const styles = read('web/android/app/src/main/res/values/styles.xml');
    expect(styles).toContain('<item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>');
  });
});
