/** A page to print: plain text only, laid out by printPage. */
export interface PrintSheet {
  title: string;
  subtitle: string;
  rows: { time: string; text: string; details: string[] }[];
  notes: string[];
}

/** The installed apps have no printer dialog of their own: they share the link instead. */
export const canPrint = () => false;
export function printPage(_sheet: PrintSheet, _language: string): void {}
