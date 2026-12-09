import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..');
const readJson = (file: string): unknown => JSON.parse(readFileSync(join(root, file), 'utf8'));

describe('web build config', () => {
  it('exports the web app against the same API as the EAS preview build', () => {
    const eas = readJson('eas.json') as { build: { preview: { env: { API_URL: string } } } };
    const pkg = readJson('package.json') as { scripts: Record<string, string> };
    const previewApi = eas.build.preview.env.API_URL;
    expect(pkg.scripts['export:web']).toContain(`API_URL=${previewApi} `);
    expect(pkg.scripts['web:staging']).toContain(`API_URL=${previewApi} `);
  });

  it('has a standalone PWA manifest whose icons exist', () => {
    const manifest = readJson('public/manifest.json') as {
      display: string;
      icons: { src: string }[];
    };
    expect(manifest.display).toBe('standalone');
    for (const icon of manifest.icons) {
      expect(() => readFileSync(join(root, 'public', icon.src))).not.toThrow();
    }
  });

  it('serves iOS home-screen meta tags and safe-area viewport', () => {
    const html = readFileSync(join(root, 'public', 'index.html'), 'utf8');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('apple-mobile-web-app-capable');
    expect(html).toContain('/icons/apple-touch-icon.png');
    expect(html).toContain('/manifest.json');
  });
});
