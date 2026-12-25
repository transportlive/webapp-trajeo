/** The transport companies of the mock. Their figures and prices are made up or absent; names, links and licences are real. */
import type { Carrier } from '../../src/models/carrier.ts';

const CC_BY = { license: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' };

const all: Carrier[] = [
  {
    id: 'tec',
    name: 'TEC',
    shortName: 'TEC',
    color: 'FFCD00',
    textColor: '000000',
    region: 'Wallonie',
    kinds: ['metro', 'tram', 'bus'],
    website: 'https://www.letec.be',
    languages: ['fr'],
    capabilities: { positions: 'measured', delays: true, alerts: true, crowding: true, body: true },
    attribution: { text: 'Source: LETEC – Open Data – 2026-12-22', ...CC_BY, datasetDate: '2026-12-22' },
    available: true,
  },
  {
    id: 'stib',
    name: 'STIB-MIVB',
    shortName: 'STIB',
    color: '0B5FA5',
    textColor: 'FFFFFF',
    region: 'Bruxelles',
    kinds: ['metro', 'tram', 'bus'],
    website: 'https://www.stib-mivb.be',
    languages: ['fr', 'nl'],
    capabilities: { positions: 'measured', delays: false, alerts: true, crowding: true, body: true },
    attribution: { text: 'Source: STIB-MIVB – Open Data – 2026-12-21', ...CC_BY, datasetDate: '2026-12-21' },
    available: true,
  },
  {
    id: 'delijn',
    name: 'De Lijn',
    shortName: 'De Lijn',
    color: 'FFDD00',
    textColor: '333333',
    region: 'Vlaanderen',
    kinds: ['tram', 'bus'],
    website: 'https://www.delijn.be',
    languages: ['nl'],
    capabilities: { positions: 'estimated', delays: true, alerts: true, crowding: false, body: false },
    attribution: { text: 'Source: De Lijn – Open Data – 2026-12-20', ...CC_BY, datasetDate: '2026-12-20' },
    available: true,
  },
  {
    id: 'sncb',
    name: 'SNCB-NMBS',
    shortName: 'SNCB',
    color: '0069B4',
    textColor: 'FFFFFF',
    region: 'Belgique',
    kinds: ['train'],
    website: 'https://www.belgiantrain.be',
    languages: ['fr', 'nl', 'de', 'en'],
    capabilities: { positions: 'estimated', delays: true, alerts: true, crowding: true, body: false },
    attribution: { text: 'Source: SNCB-NMBS – Open Data – 2026-12-22', ...CC_BY, datasetDate: '2026-12-22' },
    available: true,
  },
];

/** A company that the app has never heard of, to check that it needs no change. */
const extra: Carrier = {
  id: 'valbus',
  name: 'Val Bus',
  shortName: 'VAL',
  color: null,
  textColor: null,
  region: 'Hautes Fagnes',
  kinds: ['bus'],
  website: 'https://example.org',
  languages: ['fr'],
  capabilities: { positions: 'measured', delays: true, alerts: false, crowding: true, body: true },
  attribution: { text: 'Source: Val Bus', url: 'https://example.org', license: 'CC0' },
  available: true,
};

export const carriers: Carrier[] = process.env.MOCK_EXTRA === '1' ? [...all, extra] : all;
export const carrierById = new Map(carriers.map((carrier) => [carrier.id, carrier]));

/** Its feeds stopped 40 minutes ago: no vehicle and no announced time any more. The others go on. */
export const SILENT = process.env.MOCK_SILENT ?? '';
