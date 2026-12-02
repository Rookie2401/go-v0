/**
 * Is an English meaning ONLY a cross-reference to another entry? ("alternative spelling of aquél", "plural of Haus", "inflection of gehen",
 * "synonym of X".) Such a line names a word; it does not say what the word means, so it cannot be the meaning a review card shows
 * (owner, 2026-11-25: a card whose meaning is only a cross-reference is an UNKNOWN card). Language-neutral: it reads the English gloss alone, in the
 * shape the dictionaries (Wiktionary via kaikki.org) write it. Imports nothing.
 */
const RELATION = [
  'alternative (?:spelling|form|letter-case form|typography|reconstruction)', 'alternate (?:spelling|form)', 'variant(?: spelling| form)?', 'obsolete (?:spelling|form|typography)', 'archaic (?:spelling|form)',
  'dated (?:spelling|form)', 'nonstandard (?:spelling|form)', 'non-standard (?:spelling|form)', 'informal (?:spelling|form)', 'rare (?:spelling|form)', 'superseded (?:spelling|form)', 'former (?:spelling|form)',
  'pre-reform spelling', 'bare infinitive(?: \\([^)]*\\))?', 'to-infinitive', 'infinitive construct', 'infinitive absolute', 'defective spelling', 'excessive spelling', 'plene spelling', 'monotonic form', 'polytonic form', 'katharevousa form', 'demotic form', 'pre-\\d{4} spelling', 'post-\\d{4} spelling', 'standard (?:spelling|form)', 'misspelling', 'common misspelling', 'eye dialect(?: spelling)?', 'pronunciation spelling', 'uncommon (?:spelling|form)',
  'short(?:ened)? form', 'clipping', 'ellipsis', 'contraction', 'abbreviation', 'initialism', 'acronym', 'apocopic form', 'apocopated form', 'aphetic form', 'syncopic form', 'elided form', 'combining form',
  'synonym', 'romanization', 'romanisation', 'transliteration', 'form', 'inflection', 'inflected form', 'conjugation', 'declension',
  '(?:(?:first|second|third|1st|2nd|3rd)[- ]person |singular |plural |dual |masculine |feminine |neuter |common |definite |indefinite |nominative |genitive |dative |accusative |ablative |vocative |locative |instrumental |oblique |direct |construct |absolute |emphatic |strong |weak |mixed |present |past |preterite |imperfect |perfect |pluperfect |future |conditional |subjunctive |indicative |imperative |infinitive |active |passive |middle |mediopassive |positive |comparative |superlative |diminutive |augmentative |pejorative |endearing |negative |formal |polite |familiar |simple |short |long |attributive |predicative |verbal |supine |gerund |gerundive |participle |and |or |/|,)*(?:singular|plural|dual|masculine|feminine|neuter|nominative|genitive|dative|accusative|ablative|vocative|locative|instrumental|oblique|construct state|definite(?: state| form)?|indefinite(?: form)?|present(?: tense)?|past(?: tense)?|preterite|imperfect|perfect|pluperfect|future|conditional|subjunctive|indicative|imperative|infinitive|participle|present participle|past participle|gerund|gerundive|supine|verbal noun|comparative(?: degree| form)?|superlative(?: degree| form)?|diminutive|augmentative|passive|active|mediopassive|causative|female equivalent|male equivalent|feminine equivalent|masculine equivalent|nominalization|nominalisation|agent noun|abstract noun|equative|elative)',
];
const XREF = new RegExp(`^(?:\\((?:[^)]*)\\)\\s*)*(?:${RELATION.join('|')})(?: form)? of\\b`, 'iu');
const SHORT_FOR = /^(?:\((?:[^)]*)\)\s*)*short for\b/iu;

/** True when the WHOLE meaning is a pointer to another entry. A meaning that points and then explains ("plural of X: houses") is not: what follows a colon or dash is read as the meaning. */
export function isCrossReferenceOnly(meaning: string | undefined): boolean {
  const g = (meaning ?? '').trim();
  if (!g) return false;
  // "imperfect middle/passive indicative of X": a slash between two labels is read as a space
  const plain = g.replace(/\s*\/\s*/g, ' ');
  if (!(XREF.test(g) || XREF.test(plain) || SHORT_FOR.test(g))) return false;
  // "plural of X: houses" / "alternative form of X; a house": the part after the pointer is a meaning of its own
  const tail = /(?::|;|—|–| - )\s*(.+)$/u.exec(g)?.[1]?.trim();
  if (tail && /\p{L}{2}/u.test(tail) && !XREF.test(tail)) return false;
  return true;
}

/** Words that only name a grammatical form ("first-person singular present"): a tail made of these is a label, not a meaning. */
const LABEL_WORD = /^(?:first|second|third|1st|2nd|3rd|person|singular|plural|dual|masculine|feminine|neuter|common|animate|inanimate|personal|virile|nonvirile|definite|indefinite|nominative|genitive|dative|accusative|ablative|vocative|locative|instrumental|prepositional|partitive|oblique|direct|construct|absolute|emphatic|state|strong|weak|mixed|present|past|preterite|imperfect|imperfective|perfect|perfective|pluperfect|aorist|future|conditional|subjunctive|indicative|imperative|optative|jussive|infinitive|active|passive|middle|mediopassive|positive|comparative|superlative|degree|negative|affirmative|formal|informal|polite|familiar|simple|short|long|attributive|predicative|verbal|supine|gerund|gerundive|participle|adverbial|noun|form|forms|tense|mood|case|gender|number|voice|all|genders|cases|and|or|of|the|in|with|only|also|sg|pl|m|f|n)$/iu;

/**
 * The meaning a cross-reference goes on to give after naming its headword: "agent noun of lehren: one who teaches, teacher" gives
 * "one who teaches, teacher"; "plural of Haus" gives undefined. What stands in brackets after the headword (its transliteration, the headword's own
 * gloss) is not that meaning, nor is a tail that only names a form ("inflection of gehen: first-person singular present") or sends the reader on
 * ("see X").
 */
export function meaningAfterCrossReference(meaning: string | undefined): string | undefined {
  const g = (meaning ?? '').trim();
  if (!g) return undefined;
  const plain = g.replace(/\s*\/\s*/g, ' ');
  if (!(XREF.test(g) || XREF.test(plain) || SHORT_FOR.test(g))) return undefined;
  let open = g;
  for (let prev = ''; prev !== open; ) { prev = open; open = open.replace(/\([^()]*\)/gu, ' '); }
  const tail = /(?::|;|—|–)\s*(.+)$/u.exec(open)?.[1]?.trim().replace(/[.\s]+$/u, '');
  if (!tail || !/\p{L}{2}/u.test(tail) || XREF.test(tail) || /^(?:see|compare|cf\.?)(?:\s|$)/iu.test(tail)) return undefined;
  const words = tail.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.every((w) => LABEL_WORD.test(w))) return undefined;
  return tail;
}

/** The headword a cross-reference points at ("alternative spelling of aquél" gives "aquél"), or undefined when the meaning is not only a cross-reference. */
export function crossReferenceTarget(meaning: string | undefined): string | undefined {
  const g = (meaning ?? '').trim();
  if (!isCrossReferenceOnly(g)) return undefined;
  const read = XREF.test(g) || SHORT_FOR.test(g) ? g : g.replace(/\s*\/\s*/g, ' ');
  const after = read.replace(XREF, '').replace(SHORT_FOR, '').trim();
  const head = after.split(/[,;:(—–]| - /u)[0]?.trim().replace(/[.]+$/u, '');
  return head || undefined;
}
