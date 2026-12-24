/** `/v1/statistics/*`: made-up figures of about two years, with holes. MOCK_STATISTICS=none answers like the first day. */
import type { Caveat, HourFigures, LineRanking, PeriodComparison, PeriodFigures, PeriodUnit, StatisticsPeriod, StatisticsReport, TripFigures } from '../../src/models/statistics.ts';
import { carriers } from './carriers.ts';
import { routeById, routes } from './data.ts';
import type { Answer, Call } from './http.ts';
import { Failure, hash } from './http.ts';
import { now } from './settings.ts';
import { localOf } from './statistics.ts';

const DAY_MS = 86_400_000;
const HISTORY_DAYS = 800;
const isEmpty = () => process.env.MOCK_STATISTICS === 'none';

const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const plus = (date: string, days: number) => iso(new Date(toDate(date).getTime() + days * DAY_MS));
const weekday = (date: string) => (toDate(date).getUTCDay() + 6) % 7;
const monday = (date: string) => plus(date, -weekday(date));
const lastDay = () => plus(localOf(now()).date, -1);
const firstDay = () => plus(lastDay(), -HISTORY_DAYS);

function weekOf(date: string): string {
  const year = plus(monday(date), 3).slice(0, 4);
  const first = monday(`${year}-01-04`);
  const number = Math.round((toDate(monday(date)).getTime() - toDate(first).getTime()) / (7 * DAY_MS)) + 1;
  return `${year}-W${String(number).padStart(2, '0')}`;
}

const nameOf = (unit: PeriodUnit, date: string) => (unit === 'week' ? weekOf(date) : date.slice(0, { day: 10, month: 7, year: 4 }[unit]));

interface Span {
  id: string;
  unit: PeriodUnit;
  from: string;
  to: string;
}

function parse(text: string): Span {
  const bad = () => new Failure(400, 'bad_request');
  if (/^\d{4}-W\d{2}$/.test(text)) {
    const from = plus(monday(`${text.slice(0, 4)}-01-04`), 7 * (Number(text.slice(6)) - 1));
    if (weekOf(from) !== text) throw bad();
    return { id: text, unit: 'week', from, to: plus(from, 6) };
  }
  const unit = ({ 4: 'year', 7: 'month', 10: 'day' } as const)[text.length];
  const from = text + '-01-01'.slice(text.length - 4);
  if (!unit || !/^\d{4}-\d{2}-\d{2}$/.test(from) || Number.isNaN(toDate(from).getTime()) || iso(toDate(from)) !== from) throw bad();
  const next = unit === 'year' ? `${Number(text) + 1}-01-01` : unit === 'month' ? `${plus(from, 31).slice(0, 7)}-01` : plus(from, 1);
  return { id: text, unit, from, to: plus(next, -1) };
}

const around = (span: Span, days: number) => parse(nameOf(span.unit, days < 0 ? plus(span.from, -1) : plus(span.to, 1)));

function inYear(span: Span, year: number): Span | null {
  try {
    if (span.unit === 'day') return parse(plus(parse(`${year}${weekOf(span.from).slice(4)}`).from, weekday(span.from)));
    return parse(`${year}${span.id.slice(4)}`);
  } catch {
    return null;
  }
}

const isRecorded = (date: string) => date >= firstDay() && date <= lastDay() && hash(`hole ${date}`) % 40 !== 0;
/** Between 0 and 1, the same at each call. */
const chance = (key: string) => (hash(key) % 1000) / 1000;

interface Subject {
  key: string;
  carriers: string[];
  /** Trips a day. */
  volume: number;
  days: string | null;
}

const keeps = ({ days }: Subject, date: string) => !days || days === 'all' || (days === 'working') === weekday(date) < 5;

function figuresOf(trips: number, late: number): TripFigures {
  const lost = Math.round(trips * 0.015 * (0.5 + late));
  return {
    trips: trips < 5 ? null : Math.round(trips / 5) * 5,
    onTimeShare: trips < 5 ? null : Math.round((1 - 0.38 * late) * 1000) / 1000,
    medianDelay: trips < 5 ? null : Math.round(60 + 110 * late),
    p90Delay: trips < 10 ? null : Math.round(200 + 420 * late),
    cancelled: lost < 5 ? null : Math.round(lost / 5) * 5,
    cancelledShare: lost < 5 ? null : Math.round((lost / trips) * 1000) / 1000,
  };
}

function read(subject: Subject, from: string, to: string): PeriodFigures | null {
  let [trips, late, seen, working, all] = [0, 0, 0, 0, 0];
  for (let date = from; date <= to; date = plus(date, 1)) {
    if (!keeps(subject, date)) continue;
    all += 1;
    if (!isRecorded(date)) continue;
    const count = subject.volume * (weekday(date) < 5 ? 1 : 0.55);
    const winter = Math.cos((Number(date.slice(5, 7)) / 12) * 2 * Math.PI) * 0.12;
    trips += count;
    late += count * (0.45 + winter + 0.35 * chance(`${subject.key} ${date}`) + 0.05 * (2027 - Number(date.slice(0, 4))));
    seen += 1;
    working += weekday(date) < 5 ? 1 : 0;
  }
  if (seen === 0) return null;
  return { ...figuresOf(Math.round(trips), late / trips), observedShare: Math.round((seen / all) * 100) / 100, observedDays: seen, workingDays: working, carriers: subject.carriers };
}

function periodOf(span: Span, until = span.to): StatisticsPeriod {
  const end = until < lastDay() ? until : lastDay();
  const complete = end === span.to;
  return { ...span, complete, until: complete || end < span.from ? null : end };
}

function reportOf(subject: Subject, span: Span, years: number, line?: StatisticsReport['line']): StatisticsReport {
  const period = periodOf(span);
  const end = period.until ?? span.to;
  const known = ({ from, to }: Span) => !isEmpty() && to >= firstDay() && from <= lastDay();
  const figures = known(span) ? read(subject, span.from, end) : null;
  const length = (toDate(end).getTime() - toDate(span.from).getTime()) / DAY_MS;
  const compare = (other: Span): PeriodComparison => {
    if (other.id === span.id) return { period, figures, caveats: [] };
    // The same part of it, when the period is not over.
    const compared = periodOf(other, period.complete ? other.to : plus(other.from, length));
    const found = read(subject, other.from, compared.until ?? compared.to);
    const caveats: Caveat[] = found && figures && Math.abs(found.observedShare - figures.observedShare) > 0.15 ? ['coverage'] : [];
    return { period: compared, figures: found, caveats };
  };
  const previous = span.unit === 'day' ? parse(plus(span.from, -7)) : around(span, -1);
  const same = Array.from({ length: 10 }, (_, index) => inYear(span, Number(lastDay().slice(0, 4)) + 1 - index)).filter((item) => item !== null && known(item)) as Span[];
  const parts: Span[] = [];
  if (span.unit !== 'day') {
    for (let part = parse(span.unit === 'year' ? `${span.id}-01` : span.from); part.from <= span.to; part = around(part, 1)) parts.push(part);
  }
  const hours: HourFigures[] = Array.from({ length: 20 }, (_, index) => {
    const hour = index + 4;
    const peak = hour === 8 || hour === 17 ? 0.35 : 0;
    return { hour, ...figuresOf(Math.round(((figures?.trips ?? 0) / 20) * (hour > 21 ? 0.1 : 1)), 0.4 + peak + 0.1 * chance(`${span.id} ${hour}`)) };
  });
  const neighbour = (step: number) => {
    const other = around(span, step);
    return known(other) ? other.id : null;
  };
  const units = ['day', 'week', 'month', 'year'] as const;
  return {
    demo: true,
    ...(line ? { line } : null),
    period,
    navigation: { previous: neighbour(-1), next: neighbour(1), units: Object.fromEntries(units.map((unit) => [unit, nameOf(unit, figures ? end : span.from)])) as Record<PeriodUnit, string> },
    figures,
    parts: parts.map((part) => ({ period: part.id, figures: read(subject, part.from, part.to < end ? part.to : end) })),
    hours: line && (span.unit === 'day' || span.unit === 'week' || !period.complete) ? null : figures ? hours : [],
    previous: known(previous) ? compare(previous) : null,
    years: same.slice(0, years).map(compare),
  };
}

const measured = () => carriers.filter(({ capabilities }) => capabilities.delays).map(({ id }) => id);

function rankingOf(span: Span, carrier: string | null, order: string | null, limit: number): LineRanking {
  const wanted = carrier ? [carrier] : measured();
  const lines = routes.filter(({ carrierId }) => measured().includes(carrierId!) && wanted.includes(carrierId!));
  const minimumTrips = span.unit === 'day' || span.unit === 'week' ? 30 : 100;
  const rows = lines.flatMap((route) => {
    const figures = isEmpty() ? null : read({ key: route.id, carriers: [route.carrierId!], volume: 12 + (hash(route.id) % 60), days: null }, span.from, span.to);
    if (!figures) return [];
    const { trips, onTimeShare, medianDelay, p90Delay, cancelled, cancelledShare } = figures;
    return [{ routeId: route.id, carrierId: route.carrierId!, kind: route.kind!, shortName: route.shortName, longName: route.longName, trips, onTimeShare, medianDelay, p90Delay, cancelled, cancelledShare }];
  });
  const ranked = rows.filter(({ trips }) => (trips ?? 0) >= minimumTrips);
  const keyOf = (row: (typeof rows)[number]) => (order === 'cancelled' ? -(row.cancelledShare ?? 0) : order === 'punctual' ? -(row.onTimeShare ?? 0) : (row.onTimeShare ?? 1));
  return { demo: true, period: periodOf(span), minimumTrips, ranked: ranked.length, tooSmall: rows.length - ranked.length, items: ranked.sort((a, b) => keyOf(a) - keyOf(b)).slice(0, limit) };
}

export async function networkStatisticsRoutes({ request, path, params }: Call): Promise<Answer | undefined> {
  if (request.method !== 'GET' || path[0] !== 'v1' || path[1] !== 'statistics') return undefined;
  if (path[2] === 'range') {
    const [from, to] = isEmpty() ? [null, null] : [firstDay(), lastDay()];
    const latest = to && { day: to, week: weekOf(to), month: to.slice(0, 7), year: to.slice(0, 4) };
    return { json: { demo: true, from, to, collecting: isEmpty(), latest, carriers: from ? measured().map((id) => ({ id, from, to })) : [] } };
  }
  const span = parse(params.get('period') ?? '');
  const carrier = params.get('carrier');
  if (carrier && !carriers.some(({ id }) => id === carrier)) throw new Failure(400, 'bad_request');
  const years = Number(params.get('years') ?? 5);
  if (path[2] === 'network') {
    const counted = measured().filter((id) => !carrier || id === carrier);
    const subject = { key: `${carrier ?? ''}${params.get('kind') ?? ''}`, carriers: counted, volume: counted.length ? (carrier || params.get('kind') ? 4_000 : 11_000) : 0, days: params.get('days') };
    return { json: subject.volume ? reportOf(subject, span, years) : { ...reportOf({ ...subject, volume: 1 }, span, years), figures: null } };
  }
  if (path[2] === 'lines' && path[3]) {
    const route = routeById.get(path[3]);
    if (!route || !measured().includes(route.carrierId!)) throw new Failure(404, 'not_found');
    const line = { routeId: route.id, carrierId: route.carrierId!, kind: route.kind!, shortName: route.shortName, longName: route.longName };
    return { json: reportOf({ key: route.id, carriers: [route.carrierId!], volume: 12 + (hash(route.id) % 60), days: params.get('days') }, span, years, line) };
  }
  if (path[2] === 'lines') return { json: rankingOf(span, carrier, params.get('order'), Number(params.get('limit') ?? 10)) };
  return undefined;
}
