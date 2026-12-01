/** Original photographs shipped with GoReview. See THIRD-PARTY-NOTICES.md for the source files and adaptations. */
interface HomePhoto {
  id: string;
  image: string;
  place: string;
  author: string;
  source: string;
  license: string;
  licenseUrl: string;
  mobilePosition: string;
  desktopPosition: string;
}

const ccBySa4 = { license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' };
const ccBy4 = { license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
const cc0 = { license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };

const oslo: HomePhoto = {
  id: 'oslo',
  image: new URL('./photos/oslo.webp', import.meta.url).href,
  place: 'Norwegian Folk Museum, Oslo',
  author: 'P. Hughes',
  source: 'https://commons.wikimedia.org/wiki/File:Norway_Folk_Museum_-_Street_scene.jpg',
  ...ccBy4,
  mobilePosition: 'center 54%',
  desktopPosition: 'center 54%',
};

const jerusalem: HomePhoto = {
  id: 'jerusalem',
  image: new URL('./photos/jerusalem.webp', import.meta.url).href,
  place: 'Jerusalem',
  author: 'Zairon',
  source: 'https://commons.wikimedia.org/wiki/File:Jerusalem_Tempelberg_1.JPG',
  ...ccBySa4,
  mobilePosition: '0 24%',
  desktopPosition: 'center 21%',
};

const photos: Readonly<Record<string, HomePhoto>> = {
  sq: {
    id: 'berat',
    image: new URL('./photos/berat.webp', import.meta.url).href,
    place: 'Mangalem, Berat',
    author: 'Wolfgang Sauber',
    source: 'https://commons.wikimedia.org/wiki/File:Berat_-_Mangalem_4b_H%C3%A4user.jpg',
    ...ccBySa4,
    mobilePosition: 'center 45%',
    desktopPosition: 'center 45%',
  },
  es: {
    id: 'valle-de-angeles',
    image: new URL('./photos/valle-de-angeles.webp', import.meta.url).href,
    place: 'Valle de Ángeles, Honduras',
    author: 'Luis Alfredo Romero',
    source: 'https://commons.wikimedia.org/wiki/File:Valle_de_Angeles_street.jpg',
    ...ccBy4,
    mobilePosition: 'center 48%',
    desktopPosition: 'center 51%',
  },
  de: {
    id: 'rothenburg',
    image: new URL('./photos/rothenburg.webp', import.meta.url).href,
    place: 'Rothenburg ob der Tauber',
    author: 'Roman Kraft',
    source: 'https://commons.wikimedia.org/wiki/File:Rothenburg_ob_der_Tauber,_Germany.jpg',
    ...cc0,
    mobilePosition: 'center 49%',
    desktopPosition: 'center 48%',
  },
  hi: {
    id: 'varanasi',
    image: new URL('./photos/varanasi.webp', import.meta.url).href,
    place: 'Scindia Ghat, Varanasi',
    author: 'travelwayoflife',
    source: 'https://commons.wikimedia.org/wiki/File:Scindia_Ghat_in_morning,_Varanasi,_Uttar_Pradesh,_India_(2012).jpg',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    mobilePosition: 'center 44%',
    desktopPosition: 'center 36%',
  },
  th: {
    id: 'bangkok',
    image: new URL('./photos/bangkok.webp', import.meta.url).href,
    place: 'Wat Phra Kaew, Bangkok',
    author: 'Nawit science',
    source: 'https://commons.wikimedia.org/wiki/File:Temple_of_the_Emerald_Buddha.jpg',
    ...ccBySa4,
    mobilePosition: 'center 48%',
    desktopPosition: 'center 43%',
  },
  nb: oslo,
  nn: oslo,
  la: {
    id: 'roman-forum',
    image: new URL('./photos/roman-forum.webp', import.meta.url).href,
    place: 'Roman Forum, Rome',
    author: 'Joseolgon',
    source: 'https://commons.wikimedia.org/wiki/File:Forum_Romanum_Rome.jpg',
    ...ccBy4,
    mobilePosition: 'center 43%',
    desktopPosition: 'center 40%',
  },
  he: jerusalem,
  // Biblical Aramaic (Ezra's letters concern the Temple in Jerusalem): the same credited photograph until one of its own is chosen.
  arc: jerusalem,
  // 2026-12-01: the four languages that had none (owner: "Go ahead with those three, and find Russian too"); originals checked on Commons that day
  ru: {
    id: 'moscow',
    image: new URL('./photos/moscow.webp', import.meta.url).href,
    place: 'Moscow Kremlin and Bolshoy Kamenny Bridge',
    author: 'Andrey Korzun',
    source: 'https://commons.wikimedia.org/wiki/File:Moscow_Kremlin_and_Bolshoy_Kamenny_Bridge_late_evening_01.JPG',
    ...ccBySa4,
    mobilePosition: '58% 50%',
    desktopPosition: 'center 46%',
  },
  fr: {
    id: 'paris',
    image: new URL('./photos/paris.webp', import.meta.url).href,
    place: 'Tour Saint-Jacques, Paris',
    author: 'Fabien Barrau',
    source: 'https://commons.wikimedia.org/wiki/File:Tour_Saint-Jacques_au_cr%C3%A9puscule.jpg',
    ...ccBySa4,
    mobilePosition: '50% 40%',
    desktopPosition: 'center 42%',
  },
  ko: {
    id: 'seoul',
    image: new URL('./photos/seoul.webp', import.meta.url).href,
    place: 'Gyeonghoeru, Gyeongbokgung Palace, Seoul',
    author: 'Frank Schulenburg',
    source: 'https://commons.wikimedia.org/wiki/File:Gyeonghoeru_(Royal_Banquet_Hall)_at_Gyeongbokgung_Palace,_Seoul.jpg',
    ...ccBySa4,
    mobilePosition: '55% 40%',
    desktopPosition: 'center 38%',
  },
  ar: {
    id: 'cairo',
    image: new URL('./photos/cairo.webp', import.meta.url).href,
    place: 'Sultan Hassan and Rifai Mosques, Cairo',
    author: 'Mustafa Waad Saeed',
    source: 'https://commons.wikimedia.org/wiki/File:Sultan_Hassan_%26_Rifai_Mosques_-_Cairo.jpg',
    ...ccBySa4,
    mobilePosition: '35% 45%',
    desktopPosition: 'center 40%',
  },
  el: {
    id: 'athens',
    image: new URL('./photos/athens.webp', import.meta.url).href,
    place: 'Acropolis, Athens',
    author: 'Stymphal',
    source: 'https://commons.wikimedia.org/wiki/File:Acropolis_of_Athens_at_dusk.jpg',
    ...ccBySa4,
    mobilePosition: 'center 39%',
    desktopPosition: 'center 35%',
  },
};

/**
 * The sign-in page's photograph (the owner, 2026-11-17: "use an image of earth, not an image of any one particular place"): the whole Earth,
 * NASA's Blue Marble from Apollo 17 (1972), public domain. No language is chosen on that page, so it is the planet, not a language's home.
 * The crop shows the top of the globe under the title (desktop) and its upper half (phone).
 */
const earth: HomePhoto = {
  id: 'earth',
  image: new URL('./photos/earth.webp', import.meta.url).href,
  place: 'The Earth from Apollo 17, 1972',
  author: 'NASA',
  source: 'https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg',
  license: 'Public domain',
  licenseUrl: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
  mobilePosition: 'center 12%',
  desktopPosition: 'center 6%',
};
export function welcomePhoto(): HomePhoto { return earth; }

export function homePhoto(languageId: string): HomePhoto | undefined {
  const language = languageId.split('-')[0].toLowerCase();
  return Object.hasOwn(photos, language) ? photos[language] : undefined;
}
