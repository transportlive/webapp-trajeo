import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { applyLanguage, learnPages, legalPages, prepareLanguage, strings } from '@/i18n';
import type { Texts } from '@/i18n';
import { en } from '@/i18n/en';
import { fr } from '@/i18n/fr';
import { learnPages as frLearnPages } from '@/i18n/fr/learnPages';
import { legalPages as frLegalPages } from '@/i18n/fr/legalPages';
import { LANGUAGES, language, parseLanguage, pickLanguage } from '@/i18n/language';
import { nl } from '@/i18n/nl';
import { ticketName } from '@/i18n/tickets';

const french = { strings: fr, learnPages: frLearnPages, legalPages: frLegalPages };
const isTree = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** "strings.map.title" and its text, for all of them. */
function leaves(value: unknown, path = ''): [string, unknown][] {
  if (!isTree(value)) return [[path, value]];
  return Object.entries(value).flatMap(([key, item]) => leaves(item, path ? `${path}.${key}` : key));
}

/** What a translator needs: where it goes, and the French text. */
const missingIn = (texts: unknown) => {
  const known = new Map(leaves(texts));
  return leaves(french)
    .filter(([path, text]) => typeof known.get(path) !== typeof text || (known.get(path) === '' && text !== ''))
    .map(([path, text]) => `${path}: ${String(text)}`);
};
const extraIn = (texts: unknown) => {
  const known = new Set(leaves(french).map(([path]) => path));
  return leaves(texts).flatMap(([path]) => (known.has(path) ? [] : [path]));
};

/** The same in the three languages, and rightly so. */
const SAME = /^(strings\.(developers\.(languages|clients)|data\.source$|vehicleKind|places\.(home|work)|alerts\.otherLanguage))/;

describe.each([['nl', nl], ['en', en]] as [string, Texts][])('texts in %s', (code, texts) => {
  it('has every French text, and nothing more', () => {
    expect(missingIn(texts)).toEqual([]);
    expect(extraIn(texts)).toEqual([]);
  });
  it('left no sentence in French', () => {
    const own = new Map(leaves(texts));
    const same = leaves(french).filter(([path, text]) => typeof text === 'string' && text.split(' ').length > 2 && own.get(path) === text && !SAME.test(path));
    expect(same.map(([path]) => path)).toEqual([]);
    const plain = leaves(texts).filter(([path, text]) => typeof text === 'string' && !path.endsWith('.slug') && /[«»]| [:;?!]|\b(vous|votre|les|des|une)\b/i.test(text));
    expect(plain.map(([path]) => path)).toEqual([]);
  });
  it('keeps the addresses of the pages', () => {
    expect(texts.learnPages.map(({ slug, paragraphs }) => [slug, paragraphs.length])).toEqual(frLearnPages.map(({ slug, paragraphs }) => [slug, paragraphs.length]));
    expect(texts.legalPages.map(({ slug }) => slug)).toEqual(frLegalPages.map(({ slug }) => slug));
    expect(texts.strings.legal.translated).not.toBe('');
    expect(code).toHaveLength(2);
  });
  it('makes its sentences without failing', () => {
    const built = leaves(texts.strings).filter((entry): entry is [string, (...args: unknown[]) => unknown] => typeof entry[1] === 'function');
    expect(built.length).toBeGreaterThan(200);
    const samples: Record<string, unknown[]> = {
      'television.spoken': ['2C3F4H5J'],
      'traffic.section': [{ state: 'slow', ratio: 2, reference: 'usual', trips: 4, minutes: 15 }],
      'developers.limits': [{ unitsPerMinute: 60, unitsPerDay: 5000, tokensPerAccount: 5 }],
      'statistics.chart': ['A', 'B'],
      'detour.line': [['1', '2', '3']],
      'detour.passing': [['1', '2']],
      'detour.atStops': [['A', 'B'], 2],
    };
    for (const [path, build] of built) {
      const made = JSON.stringify(build(...(samples[path] ?? [2, 3, 4, 5, 6])));
      expect([path, made]).toEqual([path, expect.not.stringMatching(/undefined|NaN|\[object/)]);
    }
  });
});

describe('language of the app', () => {
  afterEach(async () => {
    await prepareLanguage('fr');
    applyLanguage('fr');
  });
  it('changes every text in place, there and back', async () => {
    const kept = strings.map;
    const before = JSON.stringify(leaves({ strings, learnPages, legalPages }));
    for (const next of ['nl', 'en', 'nl', 'fr'] as const) {
      await prepareLanguage(next);
      applyLanguage(next);
      expect(language()).toBe(next);
    }
    expect(JSON.stringify(leaves({ strings, learnPages, legalPages }))).toBe(before);
    applyLanguage('nl');
    expect(kept.list).toBe('Als lijst');
    expect(strings.stop.accessible[1]).toBe('Toegankelijke halte');
    expect(learnPages[0].title).toBe('Verschillende netten, één kaart');
  });
  it('refuses a language that was not loaded', () => {
    expect(() => applyLanguage('xx' as 'nl')).toThrow('not ready');
  });
  it('picks the first language that it has, French otherwise', () => {
    expect(LANGUAGES).toEqual(['fr', 'nl', 'en']);
    expect(['nl', 'nl-BE', 'NL_be', 'nld', 'de', '', null].map(parseLanguage)).toEqual(['nl', 'nl', 'nl', null, null, null, null]);
    expect(pickLanguage(['de-DE', 'en-US', 'fr'])).toBe('en');
    expect(pickLanguage(['de', undefined])).toBe('fr');
  });
  it('translates the names of tickets, and leaves those it does not know', () => {
    expect(ticketName('6 voyages', 'nl')).toBe('6 ritten');
    expect(ticketName('Abonnement 12-17 ans, 1 mois', 'nl')).toBe('Abonnement 12-17 jaar, 1 maand');
    expect(ticketName('Abonnement 65 ans et plus, 1 an', 'en')).toBe('Season ticket age 65 and over, 1 year');
    expect(ticketName('Abonnement BIM, 1 an', 'nl')).toBe('Abonnement verhoogde tegemoetkoming, 1 jaar');
    expect(ticketName('Carte spéciale', 'en')).toBe('Carte spéciale');
  });
});

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(join(folder, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(folder, entry.name)] : []));

/** What is written outside of any function is read once: a text there would stay in the first language. */
function frozenTexts(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const names = new Map<string, unknown>([['strings', strings], ['learnPages', learnPages], ['legalPages', legalPages]]);
  const found: string[] = [];
  const valueOf = (node: ts.Node): unknown => {
    if (ts.isIdentifier(node)) return names.get(node.text);
    if (!ts.isPropertyAccessExpression(node)) return undefined;
    const parent = valueOf(node.expression);
    return isTree(parent) ? (parent as Record<string, unknown>)[node.name.text] : undefined;
  };
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) || ts.isTypeNode(node) || ts.isImportDeclaration(node)) return;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && isTree(valueOf(node.initializer))) return void names.set(node.name.text, valueOf(node.initializer));
    if (ts.isPropertyAccessExpression(node) && valueOf(node) !== undefined && !isTree(valueOf(node))) return void found.push(`${file.slice(file.indexOf('src/'))}: ${node.getText()}`);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('code of the app', () => {
  const files = sources(join(__dirname, '../src')).filter((file) => !file.includes('/i18n/'));
  it('keeps no text outside of a function', () => {
    expect(files.length).toBeGreaterThan(200);
    expect(files.flatMap(frozenTexts)).toEqual([]);
  });
  it('writes dates, numbers and lists in the language of the reader', () => {
    const fixed = files.filter((file) => /'fr-BE'|localeCompare\(|\.toLocale(String|DateString|TimeString)\(|Intl\.(DateTime|Number)Format\('fr/.test(readFileSync(file, 'utf8')));
    expect(fixed.map((file) => file.slice(file.indexOf('src/')))).toEqual([]);
  });
});
