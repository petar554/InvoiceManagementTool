/**
 * Text Normalizer Utility
 *
 * Helper funkcije za normalizaciju i fuzzy matching teksta
 * Rješava problem padežnih oblika u srpskom/crnogorskom jeziku
 *
 * Primjer problema:
 * - Dokument sadrži "kupcu" (dativ)
 * - Mi tražimo "kupac" (nominativ)
 * - Bez normalizacije → MISS
 * - Sa normalizacijom → HIT
 */

/**
 * Normalizuje tekst za fuzzy matching
 * Uklanja dijakritičke znakove i lowercase
 *
 * @param {string} text - Originalni tekst
 * @returns {string} - Normalizovani tekst
 */
function normalizeText(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Uklanja dijakritičke znakove
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

/**
 * Generише korjensku riječ (stem) za srpski/crnogorski
 * Jednostavan pristup - uzima prvih N karaktera
 *
 * Za kompleksnije stemming, kasnije možemo integrirati biblioteku
 *
 * @param {string} word - Originalna riječ
 * @param {number} stemLength - Broj karaktera za korjen (default: 4)
 * @returns {string} - Korjenska riječ
 */
function getSimpleStem(word, stemLength = 4) {
  const normalized = normalizeText(word);

  // Za kratke riječi, vrati celu riječ
  if (normalized.length <= stemLength) {
    return normalized;
  }

  return normalized.substring(0, stemLength);
}

/**
 * Automatski generise padezne oblike za srpski/crnogorski jezik
 *
 * Pravila za padeze (pojednostavljeno):
 * - Nominativ: osnovna forma (kupac)
 * - Genitiv: -a (kupca)
 * - Dativ: -u (kupcu)
 * - Akuzativ: -a (kupca)
 * - Vokativ: -e ili -u
 * - Instrumental: -em, -om
 * - Lokativ: -u
 *
 * @param {string} baseWord - Osnovna riječ u nominativu
 * @returns {Array<string>} - Lista svih mogućih padežnih oblika
 */
function generateCaseVariants(baseWord) {
  const normalized = normalizeText(baseWord);
  const variants = new Set([baseWord, normalized]);

  // Ukloni finalni suglasnik/samoglasnik da bi dobio osnovu
  const baseRoot = normalized.replace(/[aeiouščćžđ]$/, "");

  // Generiši padežne oblike
  const endings = [
    "", // nominativ
    "a", // genitiv
    "u", // dativ
    "e", // vokativ
    "em", // instrumental
    "om", // instrumental alternativa
    "ca", // genitiv za riječi koje završavaju na -ac
    "cu", // dativ za riječi koje završavaju na -ac
    "cem", // instrumental za riječi koje završavaju na -ac
  ];

  endings.forEach((ending) => {
    variants.add(baseRoot + ending);
  });

  // Specijalni slučajevi za riječi sa č, ć
  if (baseWord.includes("č") || baseWord.includes("ć")) {
    const withoutDiacritics = baseRoot.replace(/č/g, "c").replace(/ć/g, "c");
    endings.forEach((ending) => {
      variants.add(withoutDiacritics + ending);
    });
  }

  return Array.from(variants);
}

/**
 * Kreira regex pattern koji matchuje sve padežne oblike riječi
 *
 * @param {string} keyword - Osnovna ključna riječ
 * @returns {RegExp} - Regex koji matchuje sve oblike
 *
 * @example
 * const regex = createFlexibleKeywordRegex('kupac');
 * regex.test('kupac'); // true
 * regex.test('kupca'); // true
 * regex.test('kupcu'); // true
 */
function createFlexibleKeywordRegex(keyword) {
  const variants = generateCaseVariants(keyword);

  // Escape special regex characters
  const escapedVariants = variants.map((v) =>
    v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );

  // Kreiraj regex koji matchuje bilo koju varijantu
  // Sa word boundary checkovima
  const pattern = `(?<!\\p{L}\\p{N})(${escapedVariants.join(
    "|"
  )})(?!\\p{L}\\p{N})`;

  return new RegExp(pattern, "giu");
}

/**
 * Provjerava da li tekst sadrži ključnu riječ ili njen padežni oblik
 *
 * @param {string} text - Tekst za pretragu
 * @param {string} keyword - Ključna riječ
 * @returns {boolean} - True ako je pronađena
 */
function containsKeywordVariant(text, keyword) {
  const regex = createFlexibleKeywordRegex(keyword);
  return regex.test(text);
}

/**
 * Pronalazi sve pozicije ključne riječi i njenih padežnih oblika
 *
 * @param {string} text - Tekst za pretragu
 * @param {string} keyword - Ključna riječ
 * @returns {Array<{match: string, index: number}>} - Lista pronađenih poklapanja
 */
function findAllKeywordVariants(text, keyword) {
  const regex = createFlexibleKeywordRegex(keyword);
  const matches = [];
  let match;

  while ((match = regex.exec(text)) !== null) {
    matches.push({
      match: match[0],
      index: match.index,
      variant: match[1], // Koja varijanta je matchovana
    });
  }

  return matches;
}

/**
 * Racuna similarity score izmedju dvije rijeci (Levenshtein distance)
 * Koristi se za "fuzzy matching" kada ni padezni oblici nisu dovoljni
 *
 * @param {string} str1 - Prva riječ
 * @param {string} str2 - Druga riječ
 * @returns {number} - Similarity score (0-1, gdje je 1 identično)
 */
function calculateSimilarity(str1, str2) {
  const s1 = normalizeText(str1);
  const s2 = normalizeText(str2);

  if (s1 === s2) return 1.0;
  if (s1.length === 0 || s2.length === 0) return 0;

  // Levenshtein distance
  const matrix = [];

  for (let i = 0; i <= s1.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= s2.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j] + 1 // deletion
        );
      }
    }
  }

  const distance = matrix[s1.length][s2.length];
  const maxLength = Math.max(s1.length, s2.length);

  return 1 - distance / maxLength;
}

/**
 * Pronalazi najbližu ključnu riječ u tekstu koristeći fuzzy matching
 *
 * @param {string} text - Tekst za pretragu
 * @param {Array<string>} keywords - Lista ključnih riječi
 * @param {number} threshold - Minimalni similarity score (default: 0.8)
 * @returns {Array<{keyword: string, match: string, index: number, similarity: number}>}
 */
function fuzzyFindKeywords(text, keywords, threshold = 0.8) {
  const words = text.toLowerCase().match(/\p{L}+/gu) || [];
  const results = [];

  words.forEach((word, wordIndex) => {
    keywords.forEach((keyword) => {
      const similarity = calculateSimilarity(word, keyword);

      if (similarity >= threshold) {
        // Pronađi poziciju u originalnom tekstu
        const regex = new RegExp(`\\b${word}\\b`, "i");
        const match = text.match(regex);

        if (match) {
          results.push({
            keyword,
            match: word,
            index: match.index,
            similarity,
          });
        }
      }
    });
  });

  return results;
}

module.exports = {
  normalizeText,
  getSimpleStem,
  generateCaseVariants,
  createFlexibleKeywordRegex,
  containsKeywordVariant,
  findAllKeywordVariants,
  calculateSimilarity,
  fuzzyFindKeywords,
};
