import { APP_NAME } from '@/config';
import type { LegalPage } from '../fr/legalPages';

/**
 * TO BE READ BY A LAWYER, like the French version, which prevails until then: the app says so above each page.
 * The same sections and paragraphs as in French, in the same order.
 */
export const legalPages: LegalPage[] = [
  {
    slug: 'mentions',
    title: 'Legal notice',
    sections: [
      {
        title: 'Independence',
        paragraphs: [
          'Independent app, not affiliated with the operators nor approved by them.',
          'The names of the operators are only used to refer to the networks whose data the app shows. Their logos are not used.',
        ],
      },
      {
        title: 'Reliability of the times',
        paragraphs: [
          'The timetables come from the operators and are given for information. For an important journey, check with the operator.',
          'The estimated times are calculated by the app from the last known position. They may be wrong.',
          'For some operators, the position itself is estimated from the timetable and the announced delay. The map and the page of the vehicle say so.',
        ],
      },
      {
        title: 'Points of contact',
        paragraphs: [
          'Authorities and users can write to the address given above, in French. A person reads the messages.',
          'Is there a problem with a photo? Use “Report this photo”, without an account, or the point of contact for moderation.',
        ],
      },
    ],
  },
  {
    slug: 'privacy',
    title: 'Privacy',
    sections: [
      {
        title: 'Without an account',
        paragraphs: [
          'You can use the map, the timetables, the journeys and the alerts without an account. There is no audience measurement and no advertising.',
          'What you follow, your recent searches, your settings and the cards you read stay on your device.',
          'Your home, your work and your recent places also stay on your device, even with an account. You can erase them in “Profile”.',
        ],
      },
      {
        title: 'Your location',
        paragraphs: [
          'It is only requested when you use a feature that needs it, and never in the background.',
          'Around you: the app asks the server for the stops in an area two to three kilometres wide, with rounded limits, without sending your exact position or identifying you.',
          'Journeys: the start and the destination are sent for the calculation, then forgotten. Legal basis: the service you ask for.',
          'Address search: the text you type is sent to our server, with a point rounded to about one kilometre to sort the results. It is neither kept nor passed on to a third party.',
          'Observed area: the circle is sent for the calculation, then forgotten, unless you save it in your account.',
          'Reports about crowding or the type of bus: your location is compared with that of the vehicle, then erased.',
        ],
      },
      {
        title: 'With an account',
        paragraphs: [
          'We keep your email, your password in hashed form, your nickname, the version of the terms you accepted, what you follow, your points and your photos. Legal basis: the contract between us.',
          'If you create them, we also keep your areas, your regular journeys and the layout of your dashboard. They may reveal where you live or work: only you can see them, you can delete them one by one, and they go when the account goes.',
          'If you ask for an alert for a journey, the server compares its next departure with what the operator announces. It keeps your settings, and each alert for 48 hours: the departure, your two stops and the journey suggested instead. Legal basis: the service you ask for. It does not tell us whether you travelled.',
          'The figures of the dashboard describe the network. We never record which vehicles you take.',
          'Your address only receives service messages: link for a forgotten password, confirmation of the address, security notices, answer to your request, decision about your account. Never advertising, no images and no tracking. A provider, Infomaniak, in Switzerland, delivers them for us. Our server erases a message as soon as it has left, or after three days at the latest, and keeps a fingerprint of the address and of the account for one day so as not to fill your mailbox.',
          'Your date of birth is used to check the minimum age of 13, then it is erased.',
          'When you register and sign in, the app sends a random identifier. It recognises your device, so that you are not locked out when someone else tries to guess your password.',
          'Duration: for as long as you have your account. The link between a report and your account is deleted after 30 days.',
        ],
      },
      {
        title: 'Screens and professional accounts',
        paragraphs: [
          'Business or public authority account: we keep your screens, with their name, their stops or place, their lines and the day they were last shown. They go when the account goes.',
          'The link of a screen opens that screen and nothing else. We only keep a fingerprint of it. A link that nobody uses for a year is deleted.',
          'A television connected with a code keeps a secret in its browser. We keep the name you give it, a fingerprint of that secret, the date it was connected and the day it last showed something. You can disconnect it at any time; it is removed after a year without showing anything.',
          'Request for a public authority account: the organisation, position, work address, reason and answer are read by a person, then deleted after 180 days. Legal basis: your request.',
          'A screen measures nothing and films nothing. A control board shows totals and lines, never a vehicle or a driver.',
        ],
      },
      {
        title: 'Management of the accounts',
        paragraphs: [
          'An administrator can see your email, your nickname, your type of account, the date it was created and the number of your screens. They cannot see passwords, tokens, what you follow, places or journeys. Lists mask your email; only the page of your account shows it in full.',
          'They can change the type of an account, suspend it or delete it. Each action and its reason are kept in a log for a year. You will find them in the export of your data. When emails are available, you also get a message, with the reason if your address is confirmed. Legal basis: our legitimate interest in protecting the service and checking this access.',
          'If your account is suspended, write to contact@trajeo.be to find out why, receive a copy of your data or have it deleted.',
          'The usage statistics are totals per day, kept for two years, with no link to a person.',
        ],
      },
      {
        title: 'Notifications',
        paragraphs: [
          'They are off until you ask for them. Their text gives the line, the time and the delay, never a place that is personal to you, unless you ask for your stops to be named.',
          'In the app, they go through the services of Apple or Google. On the website, they go through the service of your browser (Google, Mozilla, Apple or Microsoft): the text is encrypted and that service cannot read it. It knows when a message leaves and for which browser. We keep the address that this service gives to your browser.',
          'We erase it when you sign out, when you turn off notifications, with your account, and at the latest 30 days after you last signed in.',
          'You can also turn them off at any time in the settings of your device or browser.',
        ],
      },
      {
        title: 'Drivers',
        paragraphs: [
          'The positions of the vehicles contain no names. The past is limited in time, without speed or vehicle identifier, and its positions are rounded to about 100 m. With the public timetable, a passage can still be linked to a planned trip. A driver can object to processing by writing to the publisher.',
        ],
      },
      {
        title: 'Your rights',
        paragraphs: [
          'You can view, export, correct and delete your data in “Profile”, then “Manage my account”. You can also ask for processing to be restricted, or object to it.',
          'You get an answer within a month. You can lodge a complaint with the Data Protection Authority, rue de la Presse 35, 1000 Brussels, dataprotectionauthority.be.',
        ],
      },
    ],
  },
  {
    slug: 'terms',
    title: 'Terms of use',
    sections: [
      {
        title: 'The service',
        paragraphs: [
          `${APP_NAME} shows the open data of several operators free of charge. The service may be interrupted, for example if one of them stops publishing its data.`,
          `${APP_NAME} sells no tickets and receives no payments.`,
        ],
      },
      {
        title: 'Your account',
        paragraphs: [
          'Accounts are only for people aged 13 or over. An account is personal. You can delete it at any time.',
          'An account may be suspended or deleted in case of abuse. The reason is recorded, and you can contest it by writing to the address in the legal notice.',
        ],
      },
      {
        title: 'Screens',
        paragraphs: [
          'A business or a public authority may show its screens in a place open to the public. Keep the source of the data and the statement of independence visible.',
          'A public authority account is granted by a person, after a request. It can be withdrawn.',
          'It is forbidden to use a screen or a control board to monitor or assess a driver.',
          'The times come from the operators and may be wrong. The screen says so when its data is old.',
        ],
      },
      {
        title: 'Your contributions',
        paragraphs: [
          'Only report what you see yourself. A report is presented as the opinion of a passenger, with its time, and soon disappears.',
          'Contributions that are false, illegal or show people may be refused or removed. The author is told why and can contest the decision.',
          'Repeated abuse may lead to contributions being suspended. Reasons are given for the decision.',
        ],
      },
      {
        title: 'Points and badges',
        paragraphs: ['They have no cash value, and cannot be given away or bought. They can be hidden without losing any other feature.'],
      },
      {
        title: 'Liability',
        paragraphs: [
          'The information comes from third parties and may be incomplete or late. The app shows its age and its nature: measured, estimated or scheduled.',
          'These terms do not limit the rights that the law guarantees you. Belgian law applies.',
        ],
      },
      {
        title: 'Order of the journeys',
        paragraphs: ['The results are sorted by arrival time, the earliest first. Nobody can pay for a place in the order.'],
      },
    ],
  },
  {
    slug: 'photos',
    title: 'Rules and licence for photos',
    sections: [
      {
        title: 'What is accepted',
        paragraphs: [
          'The outside of a vehicle, photographed from the pavement or the stop. No recognisable faces, no readable number plates, no children as the subject.',
          'Do not take photos while driving and do not get in the way of the service.',
        ],
      },
      {
        title: 'Moderation',
        paragraphs: [
          'No photo appears without the approval of a person. You are always told why a photo is refused or removed.',
          'The photo is never linked to a vehicle on the road. Only the month is shown.',
        ],
      },
      {
        title: 'Licence',
        paragraphs: [
          'You keep your rights. You allow the photo to be shown, free of charge and on a non-exclusive basis, in the app, on its website and in its presentation material, all over the world, for as long as the photo is published there.',
          'If you tick the optional box, the photo also appears in the open data under the CC BY 4.0 licence. This permission cannot be taken back.',
        ],
      },
    ],
  },
  {
    slug: 'sources',
    title: 'Sources and licences',
    sections: [],
  },
  {
    slug: 'accessibility',
    title: 'Accessibility',
    sections: [
      {
        title: 'What is provided',
        paragraphs: [
          'The list view gives the same information as the map. Every gesture has an equivalent button, including the long press and the circle of an area. Every chart is also available as a table, and no information relies on colour alone.',
          'The app follows the text size, the dark mode and the reduced motion setting of your device.',
        ],
      },
      {
        title: 'Known limits',
        paragraphs: [
          'The 3D view is an extra picture: everything it shows is also on the page of the vehicle.',
          'No complete accessibility audit has been carried out yet. The texts of the alerts come from the operators and may be hard to read.',
          'Is something in your way? Write to the contact address in the legal notice.',
        ],
      },
    ],
  },
];
