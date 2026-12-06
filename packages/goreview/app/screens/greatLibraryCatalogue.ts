// Keep availability explicit: a prepared app is not an App Store listing.
type Reader = { title: string; language: string } & (
  { state: 'web'; url: string } | { state: 'pending'; note: string }
);
export interface LibraryEntry {
  id: string;
  date: string;
  kind: 'author' | 'work' | 'collection' | 'event';
  category: 'Sacred Scripture' | 'Epic Poetry' | 'Mathematics';
  title: string;
  original: string;
  originalLang: string;
  photo: 'he' | 'el' | 'ar';
  intro: string;
  readers: readonly Reader[];
}
const pages = 'https://rookie2401.github.io/';
export const libraryCatalogue: readonly LibraryEntry[] = [
  {
    id: 'bible', date: 'First millennium BC–first century AD', kind: 'collection',
    category: 'Sacred Scripture', title: 'The Bible', original: 'Biblia', originalLang: 'la', photo: 'he',
    intro: 'Scripture spans centuries of composition. Choose an edition to open its dedicated Biblia reader.',
    readers: [
      { title: 'Biblia', language: 'Biblical Hebrew', state: 'web', url: pages + 'biblia/' },
      { title: 'Biblia Español', language: 'Spanish', state: 'web', url: pages + 'biblia-spanish/' },
      { title: 'Biblia Deutsch', language: 'German', state: 'web', url: pages + 'biblia-german/' },
      { title: 'Biblia Hindi', language: 'Hindi', state: 'web', url: pages + 'biblia-hindi/' },
    ],
  },
  {
    id: 'homer', date: 'Traditionally placed around the eighth century BC', kind: 'author',
    category: 'Epic Poetry', title: 'Homer', original: 'Ὅμηρος', originalLang: 'el', photo: 'el',
    intro: 'The Greek epic tradition associated with Homer, from the wrath of Achilles to the long return of Odysseus. The app also includes the 33 Homeric Hymns.',
    readers: [
      { title: 'Iliad · Odyssey · Homeric Hymns', language: 'Homeric Greek', state: 'pending', note: 'No public reader link yet.' },
    ],
  },
  {
    id: 'elements', date: 'c. 300 BC', kind: 'work',
    category: 'Mathematics', title: 'Euclid’s Elements', original: 'Στοιχεῖα', originalLang: 'el', photo: 'ar',
    intro: 'Euclid’s thirteen books present geometry and number theory through definitions, propositions, and proofs.',
    readers: [{ title: 'Elements', language: 'Ancient Greek', state: 'web', url: pages + 'euclid-elements/' }],
  },
];
export const libraryKinds: Readonly<Record<LibraryEntry['kind'], string>> = {
  author: 'Author', work: 'Standalone work', collection: 'Textual collection', event: 'Historical event',
};
