import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else Object.assign(out, flatten(value, path));
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  const enFlat = flatten(en);
  const hiFlat = flatten(hi);

  it('has the same keys in en and hi', () => {
    expect(Object.keys(hiFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it('has no empty strings', () => {
    for (const [key, value] of [...Object.entries(enFlat), ...Object.entries(hiFlat)]) {
      expect({ key, empty: value.trim() === '' }).toEqual({ key, empty: false });
    }
  });

  it('uses the same {{placeholders}} in both languages', () => {
    for (const key of Object.keys(enFlat)) {
      expect({ key, p: placeholders(hiFlat[key] ?? '') }).toEqual({
        key,
        p: placeholders(enFlat[key] ?? ''),
      });
    }
  });
});
