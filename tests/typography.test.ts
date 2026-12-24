import { strings } from '@/i18n';
import { legalPages } from '@/i18n/fr/legalPages';
import { learnPages } from '@/i18n/fr/learnPages';
import { noBreak, typeset } from '@/i18n/typography';

function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
  return [];
}

describe('French typography', () => {
  it('ties the signs to their word, in texts, lists and built sentences', () => {
    expect(noBreak('Durée : « un mois », 5 % ; vraiment ?')).toBe('Durée\u00a0: «\u00a0un mois\u00a0», 5\u00a0%\u00a0; vraiment\u00a0?');
    expect(noBreak('Authorization: Bearer')).toBe('Authorization: Bearer');
    const { list, build } = typeset({ list: ['a : b'], build: (name: string) => [`« ${name} »`] });
    expect([...list, ...build('x')]).toEqual(['a\u00a0: b', '«\u00a0x\u00a0»']);
  });
  it('covers all the texts of the app', () => {
    const all = [strings, legalPages, learnPages].flatMap(texts);
    expect(all.length).toBeGreaterThan(500);
    expect(all.filter((text) => / [:;?!»]|« /.test(text))).toEqual([]);
    expect(strings.developers.tokens.revoke('x')).toBe('Révoquer «\u00a0x\u00a0»');
  });
});
