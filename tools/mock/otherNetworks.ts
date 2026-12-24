/** A few lines of the other companies, written by hand. Places are real, stops in between and times are not exact. */
import type { VehicleKind } from '../../src/models/vehicle.ts';

export interface HandmadeStop {
  name: string;
  lat: number;
  lon: number;
}
export interface HandmadeLine {
  carrier: string;
  id: string;
  name: string;
  kind: VehicleKind;
  color: string;
  textColor: string;
  /** Average speed between stops, km/h. */
  speed: number;
  headway: number;
  stops: HandmadeStop[];
}

const stopsOf = (text: string): HandmadeStop[] =>
  text
    .trim()
    .split('\n')
    .map((line) => {
      const [name, lat, lon] = line.trim().split('|');
      return { name, lat: Number(lat), lon: Number(lon) };
    });

/** Stations are shared by several lines: each is written once. */
const STATIONS = Object.fromEntries(
  stopsOf(`Bruxelles-Midi|50.8354|4.3357
    Bruxelles-Central|50.8455|4.3571
    Bruxelles-Nord|50.8604|4.3614
    Ottignies|50.6736|4.5696
    Gembloux|50.5706|4.6910
    Namur|50.4688|4.8622
    Ciney|50.2908|5.0918
    Arlon|49.6803|5.8096
    Charleroi-Central|50.4047|4.4385
    Nivelles|50.5996|4.3247
    Braine-l'Alleud|50.6866|4.3770
    Mechelen|51.0176|4.4828
    Antwerpen-Berchem|51.1993|4.4326
    Antwerpen-Centraal|51.2172|4.4211
    Gent-Sint-Pieters|51.0357|3.7108
    Aalst|50.9425|4.0390
    Brugge|51.1972|3.2167
    Oostende|51.2283|2.9257
    Leuven|50.8814|4.7158
    Liège-Guillemins|50.6244|5.5667
    Mons|50.4534|3.9424
    Tournai|50.6131|3.3967`).map((stop) => [stop.name, stop]),
);
const train = (id: string, name: string, stations: string[], headway = 1800): HandmadeLine => ({
  carrier: 'sncb',
  id,
  name,
  kind: 'train',
  color: id.startsWith('S') ? '0069B4' : 'E4032E',
  textColor: 'FFFFFF',
  speed: 95,
  headway,
  stops: stations.map((station) => STATIONS[station]),
});
const urban = (carrier: string, id: string, name: string, kind: VehicleKind, color: string, headway: number, stops: string): HandmadeLine => ({
  carrier,
  id,
  name,
  kind,
  color,
  textColor: carrier === 'stib' ? 'FFFFFF' : '000000',
  speed: kind === 'metro' ? 30 : 18,
  headway,
  stops: stopsOf(stops),
});

export const otherLines: HandmadeLine[] = [
  urban('stib', '1', "Gare de l'Ouest - Stockel", 'metro', 'C4008F', 360, `GARE DE L'OUEST|50.8487|4.3211
    BEEKKANT|50.8545|4.3226
    ETANGS NOIRS|50.8567|4.3294
    SAINTE-CATHERINE|50.8513|4.3478
    DE BROUCKERE|50.8507|4.3528
    GARE CENTRALE|50.8459|4.3584
    PARC|50.8459|4.3627
    ARTS-LOI|50.8452|4.3699
    SCHUMAN|50.8429|4.3823
    MERODE|50.8395|4.3984
    MONTGOMERY|50.8381|4.4079
    STOCKEL|50.8414|4.4655`),
  urban('stib', '4', 'Gare du Nord - Stalle', 'tram', 'EE7F00', 480, `GARE DU NORD|50.8603|4.3600
    ROGIER|50.8556|4.3586
    DE BROUCKERE|50.8509|4.3526
    BOURSE|50.8480|4.3494
    ANNEESSENS|50.8449|4.3458
    GARE DU MIDI|50.8362|4.3364
    PORTE DE HAL|50.8336|4.3449
    STALLE|50.8010|4.3250`),
  urban('stib', '71', 'De Brouckère - Delta', 'bus', '4D7F1F', 540, `DE BROUCKERE|50.8511|4.3530
    GARE CENTRALE|50.8453|4.3575
    ROYALE|50.8420|4.3615
    PORTE DE NAMUR|50.8385|4.3623
    FLAGEY|50.8276|4.3724
    ULB|50.8128|4.3820
    DELTA|50.8183|4.4040`),
  urban('delijn', '1', 'Gent Flanders Expo - Wondelgem', 'tram', 'FFDD00', 600, `Gent Flanders Expo|51.0262|3.6900
    Gent Sint-Pietersstation|51.0361|3.7112
    Gent Veergrep|51.0460|3.7230
    Gent Korenmarkt|51.0545|3.7220
    Gent Rabot|51.0607|3.7137
    Wondelgem Industrieweg|51.0880|3.7120`),
  urban('delijn', '5', 'Gent Sint-Pietersstation - Dampoort', 'bus', 'A1C935', 720, `Gent Sint-Pietersstation|51.0359|3.7115
    Gent Zuid|51.0467|3.7315
    Gent Dampoort|51.0561|3.7400`),
  urban('delijn', '15', 'Linkeroever - Mortsel', 'tram', 'FFDD00', 600, `Antwerpen Linkeroever|51.2228|4.3802
    Antwerpen Groenplaats|51.2186|4.4012
    Antwerpen Meir|51.2183|4.4100
    Antwerpen Centraal Station|51.2166|4.4190
    Antwerpen Berchem Station|51.1990|4.4320
    Mortsel Gemeenteplein|51.1700|4.4560`),
  train('IC-16', 'Bruxelles-Midi - Namur - Arlon', ['Bruxelles-Midi', 'Bruxelles-Central', 'Bruxelles-Nord', 'Ottignies', 'Gembloux', 'Namur', 'Ciney', 'Arlon']),
  train('IC-05', 'Charleroi-Central - Antwerpen-Centraal', ['Charleroi-Central', 'Nivelles', "Braine-l'Alleud", 'Bruxelles-Midi', 'Bruxelles-Central', 'Bruxelles-Nord', 'Mechelen', 'Antwerpen-Berchem', 'Antwerpen-Centraal']),
  train('IC-01', 'Oostende - Liège-Guillemins', ['Oostende', 'Brugge', 'Gent-Sint-Pieters', 'Bruxelles-Midi', 'Bruxelles-Central', 'Bruxelles-Nord', 'Leuven', 'Liège-Guillemins']),
  train('IC-25', 'Mons - Namur - Liège-Guillemins', ['Tournai', 'Mons', 'Charleroi-Central', 'Namur', 'Liège-Guillemins']),
  train('S1', 'Nivelles - Antwerpen-Centraal', ['Nivelles', "Braine-l'Alleud", 'Bruxelles-Midi', 'Bruxelles-Central', 'Bruxelles-Nord', 'Mechelen', 'Antwerpen-Berchem', 'Antwerpen-Centraal']),
  train('S6', 'Aalst - Bruxelles-Nord', ['Gent-Sint-Pieters', 'Aalst', 'Bruxelles-Midi', 'Bruxelles-Central', 'Bruxelles-Nord']),
];

/** Runs only when the mock is asked for a fifth company. */
export const extraLine = urban('valbus', '7', 'Eupen - Botrange', 'bus', '2F7D5B', 600, `Eupen Rathaus|50.6300|6.0360
  Baraque Michel|50.5190|6.0630
  Signal de Botrange|50.5010|6.0930`);
