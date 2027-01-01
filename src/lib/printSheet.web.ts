import type { PrintSheet } from './printSheet';

export type { PrintSheet } from './printSheet';

export const canPrint = () => typeof window.print === 'function';

const ID = 'print-sheet';
/** On screen nothing changes. On paper only the sheet is left, in black on white. */
const CSS = `
@media screen { #${ID} { display: none } }
@media print {
  html, body { display: block !important; height: auto !important; overflow: visible !important; background: #fff !important }
  body > *:not(#${ID}) { display: none !important }
  #${ID} { font: 12pt/1.4 system-ui, sans-serif; color: #000 }
  #${ID} h1 { font-size: 18pt; margin: 0 0 2pt }
  #${ID} p { margin: 0 0 8pt }
  #${ID} table { width: 100%; border-collapse: collapse; margin: 8pt 0 }
  #${ID} tr { break-inside: avoid; border-top: .5pt solid #888 }
  #${ID} td { padding: 6pt 8pt 6pt 0; vertical-align: top }
  #${ID} td:first-child { font-weight: 700; white-space: nowrap; width: 48pt }
  #${ID} small { display: block; font-size: 10pt }
  @page { margin: 16mm }
}`;

const element = (tag: string, text: string | null, ...children: Node[]) => {
  const node = document.createElement(tag);
  // As text, never as HTML: names come from the carriers and from links.
  if (text !== null) node.textContent = text;
  node.append(...children);
  return node;
};

export function printPage({ title, subtitle, rows, notes }: PrintSheet, language: string): void {
  // Left in place after the dialog: some phones read the page after print() has returned.
  document.getElementById(ID)?.remove();
  const table = element('table', null, element('tbody', null, ...rows.map(({ time, text, details }) =>
    element('tr', null, element('td', time), element('td', text, ...details.map((detail) => element('small', detail)))))));
  const sheet = element('section', null, element('style', CSS), element('h1', title), element('p', subtitle), table, ...notes.map((note) => element('p', note)));
  sheet.id = ID;
  sheet.lang = language;
  document.body.append(sheet);
  window.print();
}
