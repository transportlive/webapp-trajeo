export type ContributionState = 'new' | 'answered' | 'accepted' | 'refused';

export interface ContributionSummary {
  id: string;
  kind: 'person' | 'institution';
  /** GitHub username or organisation. */
  name: string;
  state: ContributionState;
  createdAt: number;
}

export interface ContributionList {
  items: ContributionSummary[];
  nextCursor: string | null;
  /** New ones, whatever the filter. */
  waiting: number;
}

/** Written by a stranger: always shown as text, never as an address nor as code. */
interface Details extends ContributionSummary {
  /** Of the form, so of the answer. */
  language: 'fr' | 'nl' | 'en';
  email: string | null;
  message: string;
  decidedAt: number | null;
  /** The server deletes it then. */
  expiresAt: number;
  note: string;
}

export interface PersonContribution extends Details {
  kind: 'person';
  github: string;
  wishes: string[];
  languages: string[];
}

export interface InstitutionContribution extends Details {
  kind: 'institution';
  organisation: string;
  sector: string;
  contact: string;
  request: string;
}

export type Contribution = PersonContribution | InstitutionContribution;
