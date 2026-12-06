// Keep availability explicit: a prepared app is not an App Store listing.
type Reader = { title: string; language: string } & (
  { state: 'web'; url: string } | { state: 'pending'; note: string }
);
interface LibraryArtwork {
  image: string;
  credit: string;
  source: string;
  license: string;
  licenseUrl: string;
  desktopPosition: string;
  mobilePosition: string;
}
export interface LibraryEntry {
  id: string;
  date: string;
  timelineDate?: string;
  kind: 'author' | 'work' | 'collection' | 'event';
  category: 'Sacred Scripture' | 'Epic Poetry' | 'Mathematics';
  title: string;
  original: string;
  originalLang: string;
  artwork: LibraryArtwork;
  intro: string;
  readers: readonly Reader[];
}
const pages = 'https://rookie2401.github.io/';
const publicDomain = { license: 'Public domain', licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/' };
export const libraryCatalogue: readonly LibraryEntry[] = [
  {
    id: 'bible', date: 'First millennium BC–first century AD', timelineDate: '1st millennium BC–1st c. AD', kind: 'collection',
    category: 'Sacred Scripture', title: 'The Bible', original: 'Biblia', originalLang: 'la',
    artwork: {
      image: new URL('../photos/library/bible.webp', import.meta.url).href,
      credit: 'Philippe de Champaigne, Moses with the Ten Commandments (1648), Hermitage',
      source: 'https://commons.wikimedia.org/wiki/File:Philippe_de_Champaigne_-_Moses_with_the_Ten_Commandments_-_WGA04717.jpg',
      ...publicDomain, desktopPosition: 'center 42%', mobilePosition: 'left center',
    },
    intro: 'Scripture spans centuries of composition. Choose an edition to open its dedicated Biblia reader.',
    readers: [
      { title: 'Biblia', language: 'Biblical Hebrew', state: 'web', url: pages + 'biblia/' },
      { title: 'Biblia Español', language: 'Spanish', state: 'web', url: pages + 'biblia-spanish/' },
      { title: 'Biblia Deutsch', language: 'German', state: 'web', url: pages + 'biblia-german/' },
      { title: 'Biblia Hindi', language: 'Hindi', state: 'web', url: pages + 'biblia-hindi/' },
    ],
  },
  {
    id: 'homer', date: 'Traditionally placed around the eighth century BC', timelineDate: 'c. 8th century BC', kind: 'author',
    category: 'Epic Poetry', title: 'Homer', original: 'Ὅμηρος', originalLang: 'el',
    artwork: {
      image: new URL('../photos/library/homer.webp', import.meta.url).href,
      credit: 'Rembrandt van Rijn, Homerus (1663), Mauritshuis',
      source: 'https://commons.wikimedia.org/wiki/File:Homerus,_Rembrandt_van_Rijn,_1663,_Mauritshuis,_The_Hague.jpg',
      ...publicDomain, desktopPosition: 'center 42%', mobilePosition: '46% center',
    },
    intro: 'The Greek epic tradition associated with Homer, from the wrath of Achilles to the long return of Odysseus. The app also includes the 33 Homeric Hymns.',
    readers: [
      { title: 'Iliad · Odyssey · Homeric Hymns', language: 'Homeric Greek', state: 'pending', note: 'No public reader link yet.' },
    ],
  },
  {
    id: 'elements', date: 'c. 300 BC', kind: 'work',
    category: 'Mathematics', title: 'Euclid’s Elements', original: 'Στοιχεῖα', originalLang: 'el',
    artwork: {
      image: new URL('../photos/library/euclid.webp', import.meta.url).href,
      credit: 'Raphael, The School of Athens (geometry group, c. 1509–1511), photograph by Marie-Lan Nguyen',
      source: 'https://commons.wikimedia.org/wiki/File:School_of_Athens_Raphael_detail_01.jpg',
      ...publicDomain, desktopPosition: 'center bottom', mobilePosition: '20% bottom',
    },
    intro: 'Euclid’s thirteen books present geometry and number theory through definitions, propositions, and proofs.',
    readers: [{ title: 'Elements', language: 'Ancient Greek', state: 'web', url: pages + 'euclid-elements/' }],
  },
];
export const libraryKinds: Readonly<Record<LibraryEntry['kind'], string>> = {
  author: 'Author', work: 'Standalone work', collection: 'Textual collection', event: 'Historical event',
};
