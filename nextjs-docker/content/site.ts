/* Every fact and every word on the site. The French is Quebec French. */

export const languages = ['en', 'fr'] as const;
export type Language = (typeof languages)[number];

export const siteUrl = 'https://blaize.ca';
export const pathOf: Record<Language, string> = { en: '/', fr: '/fr' };

export const links = {
  email: 'me@blaize.ca',
  book: 'https://fantastical.app/blaize',
  github: 'https://github.com/blaizeff',
  linkedin: 'https://linkedin.com/in/blaizeff',
};

const en = {
  title: 'Blaize, Senior Full Stack Developer in Montreal',
  role: 'Senior Full Stack Developer',
  at: 'at Wave Connect',
  /* the way on from the start page: one is shown to a mouse, the other to a finger */
  goOnMouse: 'Click or scroll to continue…',
  goOnTouch: 'Tap or swipe up to continue…',
  statement: 'I design and build web applications.',
  /* [ ] marks the four phrases that answer to a touch: see `behind` */
  how: 'I work across [design], [front end], [back end] and [infrastructure].',
  invite: 'For a project or a question, send me a message.',
  contact: 'Contact',
  /* the button that leads there */
  contactMe: 'Contact me',
  message: 'Message',
  from: 'Your email',
  /* how a message could begin, shown until one is written */
  messageExample: "Hi Blaize, I'm working on…",
  emailExample: 'name@example.com',
  send: 'Send',
  sent: 'Message sent.',
  notSent: 'Message not sent.',
  sendYourself: 'Send it by email',
  needMessage: 'Enter a message.',
  needEmail: 'Enter an email address, like name@example.com.',
  copy: 'Copy address',
  copied: 'Address copied',
  selected: 'Address selected',
  book: 'Book a call',
  place: 'Montreal',
  github: 'GitHub',
  linkedin: 'LinkedIn',
  /* what the icons in the corner do */
  mute: 'Mute',
  unmute: 'Unmute',
  textVersion: 'Text version',
  spatialVersion: '3D version',
  /* only screen readers say these */
  home: 'Blaize, back to start',
  site: 'Site',
  language: 'Language',
  notFound: 'Page not found.',
};

export type CopyKey = keyof typeof en;

const fr: Record<CopyKey, string> = {
  title: 'Blaize, Développeur full stack senior à Montréal',
  role: 'Développeur full stack senior',
  at: 'chez Wave Connect',
  goOnMouse: 'Cliquez ou défilez pour continuer…',
  goOnTouch: 'Touchez ou glissez pour continuer…',
  statement: 'Je conçois et développe des applications web.',
  how: "Je travaille sur [le design], [le front-end], [le back-end] et [l'infrastructure].",
  invite: 'Pour un projet ou une question, écrivez-moi.',
  contact: 'Contact',
  contactMe: 'Me contacter',
  message: 'Message',
  from: 'Votre courriel',
  messageExample: 'Bonjour Blaize, je travaille sur…',
  emailExample: 'nom@exemple.com',
  send: 'Envoyer',
  sent: 'Message envoyé.',
  notSent: 'Message non envoyé.',
  sendYourself: "L'envoyer par courriel",
  needMessage: 'Entrez un message.',
  needEmail: 'Entrez une adresse courriel, comme nom@exemple.com.',
  copy: "Copier l'adresse",
  copied: 'Adresse copiée',
  selected: 'Adresse sélectionnée',
  book: 'Réserver un appel',
  place: 'Montréal',
  github: 'GitHub',
  linkedin: 'LinkedIn',
  mute: 'Couper le son',
  unmute: 'Activer le son',
  textVersion: 'Version texte',
  spatialVersion: 'Version 3D',
  home: 'Blaize, retour au début',
  site: 'Site',
  language: 'Langue',
  notFound: 'Page introuvable.',
};

const copy: Record<Language, Record<CopyKey, string>> = { en, fr };

/* What stands behind each of the four phrases, in the same order. A technology is only ever a name here. */
export const behind = [
  ['User research', 'Prototyping', 'Figma', 'Accessibility', 'Design systems', 'Animation'],
  ['TypeScript', 'React', 'Next.js', 'Tailwind CSS', 'TanStack Query', 'Three.js'],
  ['TypeScript', 'NestJS', 'Node.js', 'C#', 'PostgreSQL', 'Prisma', 'Redis'],
  ['Docker', 'GitHub Actions', 'GCP', 'Cloud Run', 'AWS', 'Cloudflare'],
];
/* a name that stands behind two phrases is written out once */
export const names = [...new Set(behind.flat())];

const frenchNames: Record<string, string> = {
  Prototyping: 'Prototypage',
  'User research': 'Recherche utilisateur',
  Accessibility: 'Accessibilité',
  'Design systems': 'Systèmes de design',
};

/* A straight apostrophe is fine in data, a curly one is right on the page. French as it is set in Quebec: a space
   that never breaks the line before a colon, and none before a question mark, an exclamation mark or a semicolon. */
export const typeset = (text: string) =>
  text
    .replace(/'/g, '\u2019')
    .replace(/ +([?!;])/g, '$1')
    .replace(/ +:/g, '\u00A0:');

export const textIn = (language: Language, key: CopyKey) => typeset(copy[language][key]);
export const nameIn = (language: Language, name: string) => (language === 'fr' && frenchNames[name]) || name;

/* The second sentence in parts. The odd ones are the phrases that answer to a touch. */
export const howIn = (language: Language) => textIn(language, 'how').split(/\[(.+?)\]/);
export const descriptionIn = (language: Language) =>
  `${textIn(language, 'statement')} ${howIn(language).join('')}`;
