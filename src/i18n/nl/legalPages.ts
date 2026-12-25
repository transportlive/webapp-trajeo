import { APP_NAME } from '@/config';
import type { LegalPage } from '../fr/legalPages';

/**
 * TO BE READ BY A LAWYER, like the French version, which prevails until then: the app says so above each page.
 * The same sections and paragraphs as in French, in the same order.
 */
export const legalPages: LegalPage[] = [
  {
    slug: 'mentions',
    title: 'Wettelijke vermeldingen',
    sections: [
      {
        title: 'Onafhankelijkheid',
        paragraphs: [
          'Onafhankelijke app, niet verbonden met de vervoerders en niet door hen goedgekeurd.',
          'De namen van de vervoerders worden alleen genoemd om de netten aan te duiden waarvan de app gegevens toont. Hun logo’s worden niet gebruikt.',
        ],
      },
      {
        title: 'Betrouwbaarheid van de tijden',
        paragraphs: [
          'De dienstregeling komt van de vervoerders en wordt ter informatie gegeven. Kijk voor een belangrijke reis na bij de vervoerder.',
          'De geschatte tijden worden door de app berekend op basis van de laatst bekende positie. Ze kunnen fout zijn.',
          'Bij sommige vervoerders is de positie zelf geschat, op basis van de dienstregeling en de aangekondigde vertraging. De kaart en de fiche van het voertuig geven dat aan.',
        ],
      },
      {
        title: 'Contactpunten',
        paragraphs: [
          'Overheden en gebruikers kunnen schrijven naar het adres hierboven, in het Frans. Een persoon leest de berichten.',
          'Is er een probleem met een foto? Gebruik “Deze foto melden”, zonder account, of het contactpunt voor de moderatie.',
        ],
      },
    ],
  },
  {
    slug: 'privacy',
    title: 'Privacy',
    sections: [
      {
        title: 'Zonder account',
        paragraphs: [
          'U kunt de kaart, de dienstregeling, de reizen en de meldingen zonder account bekijken. Er is geen publieksmeting en geen reclame.',
          'Wat u volgt, wat u onlangs zocht, uw instellingen en uw weetjes blijven op uw toestel.',
          'Uw thuisadres, uw werkadres en uw recente plaatsen blijven ook op uw toestel, zelfs met een account. U kunt ze wissen bij “Profiel”.',
        ],
      },
      {
        title: 'Uw positie',
        paragraphs: [
          'We vragen ze alleen als u een functie gebruikt die ze nodig heeft, en nooit op de achtergrond.',
          'In uw buurt: de app vraagt de server naar de haltes in een gebied van twee tot drie kilometer breed, met afgeronde grenzen, zonder uw exacte punt te sturen en zonder te zeggen wie u bent.',
          'Reis: vertrek en aankomst worden verstuurd voor de berekening en daarna vergeten. Rechtsgrond: de dienst die u vraagt.',
          'Adres zoeken: de getypte tekst gaat naar onze server, met een punt dat op ongeveer een kilometer is afgerond om de resultaten te rangschikken. De tekst wordt niet bewaard en niet aan derden doorgegeven.',
          'Bekeken zone: de cirkel wordt verstuurd voor de berekening en daarna vergeten, behalve als u hem in uw account opslaat.',
          'Melding over drukte of over de soort bus: uw positie wordt vergeleken met die van het voertuig en daarna gewist.',
        ],
      },
      {
        title: 'Met een account',
        paragraphs: [
          'We bewaren uw e-mailadres, uw wachtwoord in gehashte vorm, uw schuilnaam, de versie van de aanvaarde voorwaarden, wat u volgt, uw punten en uw foto’s. Rechtsgrond: de overeenkomst tussen u en ons.',
          'Als u ze aanmaakt, bewaren we ook uw zones, uw vaste reizen en de samenstelling van uw overzicht. Die kunnen tonen waar u woont of werkt: alleen u ziet ze, u kunt ze één voor één verwijderen, en ze verdwijnen samen met het account.',
          'Vraagt u een melding voor een reis, dan vergelijkt de server het volgende vertrek met wat de vervoerder aankondigt. Hij bewaart uw instellingen, en elke melding 48 uur lang: het vertrek, uw twee haltes en de reis die in de plaats wordt voorgesteld. Rechtsgrond: de dienst die u vraagt. Daaruit kunnen we niet afleiden of u hebt gereisd.',
          'De cijfers van het overzicht beschrijven het net. We noteren nooit welke voertuigen u neemt.',
          'Op uw adres krijgt u alleen berichten van de dienst: link voor een vergeten wachtwoord, bevestiging van het adres, beveiligingsberichten, antwoord op uw aanvraag, beslissing over uw account. Nooit reclame, geen afbeeldingen en geen tracking. Een dienstverlener, Infomaniak, in Zwitserland, bezorgt ze voor ons. Onze server wist een bericht zodra het is vertrokken, of uiterlijk na drie dagen, en bewaart één dag een vingerafdruk van het adres en van het account om uw mailbox niet te overladen.',
          'Uw geboortedatum dient om de minimumleeftijd van 13 jaar na te gaan en wordt daarna gewist.',
          'Bij de registratie en het aanmelden stuurt de app een willekeurig kenmerk. Daaraan herkennen we uw toestel, zodat u niet wordt geblokkeerd als iemand anders uw wachtwoord probeert te raden.',
          'Duur: zolang uw account bestaat. Het verband tussen een melding en uw account wordt na 30 dagen verwijderd.',
        ],
      },
      {
        title: 'Schermen en professionele accounts',
        paragraphs: [
          'Account voor handelaars of overheidsaccount: we bewaren uw schermen, met hun naam, hun haltes of plaats, hun lijnen en de dag waarop ze het laatst werden getoond. Ze verdwijnen samen met het account.',
          'De link van een scherm opent dat scherm en niets anders. We bewaren er alleen een vingerafdruk van. Een link die een jaar lang niet wordt gebruikt, wordt verwijderd.',
          'Een televisie die met een code is gekoppeld, bewaart een geheim in haar browser. We bewaren de naam die u haar geeft, een vingerafdruk van dat geheim, de datum waarop ze is gekoppeld en de dag waarop ze het laatst iets toonde. U kunt ze op elk moment ontkoppelen; ze wordt verwijderd als ze een jaar lang niets toont.',
          'Aanvraag voor een overheidsaccount: organisatie, functie, professioneel adres, reden en antwoord worden door een persoon gelezen en na 180 dagen verwijderd. Rechtsgrond: uw aanvraag.',
          'Een scherm meet niets en filmt niets. Een controlebord toont totalen en lijnen, nooit een voertuig of een bestuurder.',
        ],
      },
      {
        title: 'Beheer van de accounts',
        paragraphs: [
          'Een beheerder ziet uw e-mailadres, uw schuilnaam, uw soort account, de datum waarop het is gemaakt en het aantal schermen. Hij ziet geen wachtwoord, geen token, niet wat u volgt, geen plaats en geen reis. In de lijsten is uw e-mailadres verborgen; alleen de pagina van uw account toont het volledig.',
          'Hij kan de soort van een account wijzigen, het schorsen of het verwijderen. Elke handeling en haar reden worden een jaar lang in een logboek bewaard. U vindt ze in de export van uw gegevens. Als het versturen van e-mails open is, krijgt u ook een bericht, met de reden als uw adres is bevestigd. Rechtsgrond: ons gerechtvaardigd belang om de dienst te beschermen en deze toegang te controleren.',
          'Is uw account geschorst, schrijf dan naar contact@trajeo.be om de reden te kennen, een kopie van uw gegevens te krijgen of ze te laten verwijderen.',
          'De gebruiksstatistieken zijn totalen per dag, twee jaar bewaard, zonder verband met een persoon.',
        ],
      },
      {
        title: 'Pushmeldingen',
        paragraphs: [
          'Ze staan uit zolang u er niet om vraagt. De tekst noemt de lijn, het uur en de vertraging, nooit een plaats die met u te maken heeft, behalve als u vraagt om uw haltes te noemen.',
          'In de app gaan ze via de diensten van Apple of Google. Op de site gaan ze via de dienst van uw browser (Google, Mozilla, Apple of Microsoft): de tekst is versleuteld en die dienst kan hem niet lezen. Hij weet wel wanneer een bericht vertrekt en naar welke browser. We bewaren het adres dat die dienst aan uw browser geeft.',
          'We wissen het als u zich afmeldt, als u de pushmeldingen uitzet, samen met uw account, en uiterlijk 30 dagen nadat u zich het laatst hebt aangemeld.',
          'U kunt ze ook op elk moment uitzetten in de instellingen van het toestel of de browser.',
        ],
      },
      {
        title: 'Bestuurders',
        paragraphs: [
          'De posities van de voertuigen bevatten geen namen. Het verleden is beperkt in de tijd, zonder snelheid en zonder kenmerk van het voertuig, en de posities zijn afgerond op ongeveer 100 m. Met de openbare dienstregeling kan een doorkomst toch aan een geplande rit worden gekoppeld. Een bestuurder kan bezwaar maken tegen een verwerking door naar de uitgever te schrijven.',
        ],
      },
      {
        title: 'Uw rechten',
        paragraphs: [
          'U kunt uw gegevens inkijken, exporteren, verbeteren en verwijderen bij “Profiel” en daarna “Mijn account beheren”. U kunt ook vragen om een verwerking te beperken of er bezwaar tegen maken.',
          'Antwoord binnen een maand. U kunt een klacht indienen bij de Gegevensbeschermingsautoriteit, Drukpersstraat 35, 1000 Brussel, gegevensbeschermingsautoriteit.be.',
        ],
      },
    ],
  },
  {
    slug: 'terms',
    title: 'Gebruiksvoorwaarden',
    sections: [
      {
        title: 'De dienst',
        paragraphs: [
          `${APP_NAME} toont gratis de open data van verschillende vervoerders. De dienst kan worden onderbroken, bijvoorbeeld als een van hen zijn gegevens niet meer publiceert.`,
          `${APP_NAME} verkoopt geen vervoerbewijzen en ontvangt geen betalingen.`,
        ],
      },
      {
        title: 'Uw account',
        paragraphs: [
          'Een account is er alleen voor personen van 13 jaar of ouder. Het is persoonlijk. U kunt het op elk moment verwijderen.',
          'Bij misbruik kan een account worden geschorst of verwijderd. De reden wordt genoteerd, en u kunt de beslissing betwisten door te schrijven naar het adres in de wettelijke vermeldingen.',
        ],
      },
      {
        title: 'Schermen',
        paragraphs: [
          'Een handelaar of een overheid mag zijn schermen tonen op een plaats die voor het publiek toegankelijk is. Houd de bron van de gegevens en de vermelding van onafhankelijkheid zichtbaar.',
          'Een overheidsaccount wordt door een persoon toegekend, na een aanvraag. Het kan worden ingetrokken.',
          'Het is verboden een scherm of een controlebord te gebruiken om een bestuurder in het oog te houden of te beoordelen.',
          'De tijden komen van de vervoerders en kunnen fout zijn. Het scherm geeft aan wanneer zijn gegevens oud zijn.',
        ],
      },
      {
        title: 'Uw bijdragen',
        paragraphs: [
          'Meld alleen wat u zelf vaststelt. Een melding wordt getoond als de mening van een reiziger, met het tijdstip, en verdwijnt snel.',
          'Bijdragen die vals of onwettig zijn of die personen tonen, kunnen worden geweigerd of weggehaald. De auteur krijgt de reden en kan de beslissing betwisten.',
          'Herhaald misbruik kan ertoe leiden dat u geen bijdragen meer kunt leveren. De beslissing wordt gemotiveerd.',
        ],
      },
      {
        title: 'Punten en badges',
        paragraphs: ['Ze hebben geen geldwaarde, kunnen niet worden doorgegeven en niet worden gekocht. U kunt ze verbergen zonder een andere functie te verliezen.'],
      },
      {
        title: 'Aansprakelijkheid',
        paragraphs: [
          'De informatie komt van derden en kan onvolledig of te laat zijn. De app geeft aan hoe oud ze is en wat ze is: gemeten, geschat of gepland.',
          'Deze voorwaarden beperken de rechten niet die de wet u geeft. Het Belgische recht is van toepassing.',
        ],
      },
      {
        title: 'Volgorde van de reizen',
        paragraphs: ['De resultaten staan in volgorde van aankomst, de vroegste eerst. Niemand kan voor een plaats in de volgorde betalen.'],
      },
    ],
  },
  {
    slug: 'photos',
    title: 'Regels en licentie voor foto’s',
    sections: [
      {
        title: 'Wat wordt aanvaard',
        paragraphs: [
          'De buitenkant van een voertuig, gefotografeerd vanaf het trottoir of de halte. Geen herkenbare gezichten, geen leesbare nummerplaten, geen kinderen als onderwerp.',
          'Fotografeer niet terwijl u rijdt en hinder de dienst niet.',
        ],
      },
      {
        title: 'Moderatie',
        paragraphs: [
          'Geen enkele foto verschijnt zonder de goedkeuring van een persoon. U krijgt altijd de reden als een foto wordt geweigerd of weggehaald.',
          'De foto wordt nooit gekoppeld aan een voertuig dat rondrijdt. Alleen de maand wordt getoond.',
        ],
      },
      {
        title: 'Licentie',
        paragraphs: [
          'U behoudt uw rechten. U staat toe, gratis en niet-exclusief, dat de foto wordt getoond in de app, op de site en in het presentatiemateriaal ervan, over de hele wereld, zolang de foto er gepubliceerd is.',
          'Als u het niet-verplichte vakje aankruist, verschijnt de foto ook in de open data onder de licentie CC BY 4.0. Die toestemming kan niet worden ingetrokken.',
        ],
      },
    ],
  },
  {
    slug: 'sources',
    title: 'Bronnen en licenties',
    sections: [],
  },
  {
    slug: 'accessibility',
    title: 'Toegankelijkheid',
    sections: [
      {
        title: 'Wat er voorzien is',
        paragraphs: [
          'De lijst geeft dezelfde informatie als de kaart. Voor elke beweging is er een knop, ook voor lang indrukken en voor de cirkel van een zone. Elke grafiek bestaat ook als tabel, en geen enkele informatie hangt alleen van kleur af.',
          'De app volgt de tekstgrootte, de donkere weergave en de beperking van animaties op uw toestel.',
        ],
      },
      {
        title: 'Bekende beperkingen',
        paragraphs: [
          'De 3D-weergave is een extra beeld: alles wat ze toont, staat ook in de fiche van het voertuig.',
          'Er is nog geen volledige toegankelijkheidsaudit gebeurd. De teksten van de meldingen komen van de vervoerders en kunnen moeilijk te lezen zijn.',
          'Stuit u op een hindernis? Schrijf naar het contactadres in de wettelijke vermeldingen.',
        ],
      },
    ],
  },
];
