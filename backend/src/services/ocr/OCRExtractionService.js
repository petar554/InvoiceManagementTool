/**
 * OCR Extraction Service
 *
 * Low-level OCR operacije i ekstrakcija strukturiranih podataka iz dokumenata
 * Podržava PDF i DOCX formate
 *
 * @module OCRExtractionService
 */

const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");
const { createWorker } = require("tesseract.js");
const { pdfToPng } = require("pdf-to-png-converter");
const {
  PIB_PATTERN,
  LOCAL_ACCOUNT_PATTERN,
  IBAN_PATTERN,
  QR_CODE_PATTERN,
  QR_URL_PATTERN,
  PIB_CONTEXT_KEYWORDS,
} = require("./config/documentPatterns");
const {
  normalizeText,
  createFlexibleKeywordRegex,
  findAllKeywordVariants,
} = require("./utils/textNormalizer");

class OCRExtractionService {
  /**
   * Ekstraktuje tekst iz PDF dokumenta
   *
   * @param {Buffer} buffer - PDF dokument kao buffer
   * @returns {Promise<Object>} - { text: string, pageCount: number, metadata: object }
   * @throws {Error} - Ako PDF je corrupted ili nečitljiv
   */
  async extractTextFromPDF(buffer) {
    try {
      if (!Buffer.isBuffer(buffer)) {
        throw new Error("Invalid input: buffer is required");
      }

      const data = await pdfParse(buffer);
      const extractedText = data.text || "";

      // Smart fallback: Ako PDF nema text layer (< 50 chars), pokušaj OCR
      if (extractedText.trim().length < 50) {
        console.log(
          "PDF has minimal text content (<50 chars). Attempting OCR..."
        );

        try {
          const ocrResult = await this.extractTextFromImagePDF(buffer, {
            lang: "eng",
          });

          return {
            text: ocrResult.text,
            pageCount: ocrResult.pageCount,
            metadata: {
              info: data.info || {},
              version: data.version || null,
              ocrUsed: true,
              ocrConfidence: ocrResult.confidence,
              ocrMethod: ocrResult.ocrMethod,
            },
          };
        } catch (ocrError) {
          console.warn("OCR fallback failed:", ocrError.message);
          // Ako OCR ne uspe, vrati originalni (prazan) text
          return {
            text: extractedText,
            pageCount: data.numpages || 0,
            metadata: {
              info: data.info || {},
              version: data.version || null,
              ocrUsed: false,
              ocrError: ocrError.message,
            },
          };
        }
      }

      return {
        text: extractedText,
        pageCount: data.numpages || 0,
        metadata: {
          info: data.info || {},
          version: data.version || null,
          ocrUsed: false,
        },
      };
    } catch (error) {
      throw new Error(`PDF extraction failed: ${error.message}`);
    }
  }

  /**
   * Ekstraktuje tekst iz skeniranog PDF-a (slike) koristeći OCR
   *
   * Koristi se za PDF dokumente koji nemaju text layer (skenirani dokumenti).
   * Konvertuje PDF u PNG sliku i pokreće Tesseract OCR.
   *
   * @param {Buffer} buffer - PDF dokument kao buffer
   * @param {Object} options - OCR opcije
   * @param {string} options.lang - Jezik za OCR (default: 'eng')
   * @param {number} options.pageNumber - Broj stranice za OCR (default: 1 - prva stranica)
   * @returns {Promise<Object>} - { text: string, pageCount: number, confidence: number }
   * @throws {Error} - Ako OCR processing ne uspe
   */
  async extractTextFromImagePDF(buffer, options = {}) {
    const { lang = "eng", pageNumber = 1 } = options;
    let worker = null;

    try {
      if (!Buffer.isBuffer(buffer)) {
        throw new Error("Invalid input: buffer is required");
      }

      // 1. Konvertuj PDF u PNG slike
      const pngPages = await pdfToPng(buffer, {
        outputType: "buffer",
        viewportScale: 2.0, // 2x scale za bolju OCR tačnost
        pagesToProcess: [pageNumber], // Obradi samo specificiranu stranicu
      });

      if (!pngPages || pngPages.length === 0) {
        throw new Error(`Failed to convert PDF page ${pageNumber} to image`);
      }

      const pageImage = pngPages[0];

      // 2. Pokreni Tesseract OCR worker
      worker = await createWorker(lang, 1, {
        errorHandler: (err) => console.error("Tesseract error:", err),
      });

      // Konfiguriši OCR parametre za fakture/dokumente
      await worker.setParameters({
        tessedit_pageseg_mode: "1", // Automatic page segmentation with OSD
        tessedit_char_whitelist: "", // Bez ograničenja - omogući sve karaktere
      });

      // 3. Prepoznaj tekst sa slike
      const { data } = await worker.recognize(pageImage.content);

      // 4. Cleanup
      await worker.terminate();
      worker = null;

      return {
        text: data.text || "",
        pageCount: pageImage.pageNumber || 1,
        confidence: data.confidence || 0,
        ocrMethod: "tesseract",
        processedPage: pageNumber,
      };
    } catch (error) {
      // Cleanup worker u slučaju greške
      if (worker) {
        try {
          await worker.terminate();
        } catch (cleanupError) {
          console.error("Failed to cleanup Tesseract worker:", cleanupError);
        }
      }
      throw new Error(`OCR extraction failed: ${error.message}`);
    }
  }

  /**
   * Ekstraktuje tekst iz DOCX dokumenta
   *
   * @param {Buffer} buffer - DOCX dokument kao buffer
   * @returns {Promise<Object>} - { text: string }
   * @throws {Error} - Ako DOCX je corrupted ili nečitljiv
   */
  async extractTextFromDOCX(buffer) {
    try {
      if (!Buffer.isBuffer(buffer)) {
        throw new Error("Invalid input: buffer is required");
      }

      const result = await mammoth.extractRawText({ buffer });

      return {
        text: result.value || "",
        messages: result.messages || [],
      };
    } catch (error) {
      throw new Error(`DOCX extraction failed: ${error.message}`);
    }
  }

  /**
   * Ekstraktuje PIB brojeve iz teksta sa kontekstualnom analizom
   *
   * PIB format: 8 cifara (npr. 02987654)
   * Koristi sequential keyword consumption sa directional priority
   *
   * @param {string} text - OCR tekst dokumenta
   * @returns {Array<Object>} - [{ pib: string, context: string, position: 'ISSUER'|'RECEIVER'|'UNKNOWN' }]
   */
  extractPIBs(text) {
    if (!text || typeof text !== "string") {
      return [];
    }

    const pibs = [];
    const matches = [...text.matchAll(PIB_PATTERN)];

    if (matches.length === 0) {
      return [];
    }

    // Sequential processing: Obrađuj PIB-ove po redosljedu u dokumentu
    const usedKeywords = new Set(); // Pamti pozicije već iskorišćenih keywords

    for (let i = 0; i < matches.length; i++) {
      const match = matches[i];
      const pib = match[0];
      const pibIndex = match.index;
      const nextPibIndex = i < matches.length - 1 ? matches[i + 1].index : null;

      // Pronađi najbliži neiskorišćen keyword
      const positionData = this._determinePIBPositionWithConsumption(
        text,
        pibIndex,
        pib.length,
        usedKeywords,
        nextPibIndex // Proslijedi poziciju sljedećeg PIB-a
      );

      pibs.push({
        pib,
        context: positionData.context.trim(),
        position: positionData.position,
        direction: positionData.direction,
        keywordPosition: positionData.keywordPosition,
        index: pibIndex,
      });

      // Označi keyword kao iskorišćen
      if (positionData.keywordPosition !== null) {
        usedKeywords.add(positionData.keywordPosition);
      }
    }

    // Deduplikacija (isti PIB se može pojaviti više puta)
    return this._deduplicatePIBs(pibs);
  }

  /**
   * Određuje PIB poziciju koristeći sequential keyword consumption
   * Traži najbliži NEISKORIŠĆEN keyword prije ili poslije PIB-a
   *
   * @private
   * @param {string} text - Puni tekst dokumenta
   * @param {number} pibIndex - Index pozicije PIB-a
   * @param {number} pibLength - Dužina PIB string-a
   * @param {Set} usedKeywords - Set pozicija već iskorišćenih keywords
   * @param {number|null} nextPibIndex - Index sljedećeg PIB-a (za AFTER validaciju)
   * @returns {Object} - { position, context, direction, keywordPosition }
   */
  _determinePIBPositionWithConsumption(
    text,
    pibIndex,
    pibLength,
    usedKeywords,
    nextPibIndex = null
  ) {
    const BEFORE_WINDOW = 150;
    const AFTER_WINDOW = 50;

    // Pronađi sve keywords u BEFORE i AFTER windowima
    const beforeStart = Math.max(0, pibIndex - BEFORE_WINDOW);
    const afterEnd = Math.min(text.length, pibIndex + pibLength + AFTER_WINDOW);

    const beforeText = text.substring(beforeStart, pibIndex);
    const afterText = text.substring(pibIndex + pibLength, afterEnd);

    // Nađi sve keywords u BEFORE window-u
    const beforeKeywords = this._findAllKeywords(
      beforeText,
      beforeStart,
      usedKeywords
    );

    // Nađi sve keywords u AFTER window-u
    const afterKeywords = this._findAllKeywords(
      afterText,
      pibIndex + pibLength,
      usedKeywords
    );

    // Prioritet: BEFORE keywords > AFTER keywords
    // Uzmi najbliži neiskorišćen keyword

    // 1. Provjeri BEFORE keywords (najbliži PIB-u = najveći index)
    if (beforeKeywords.length > 0) {
      // Sortiraj od najbližeg (najveći index u before tekstu)
      beforeKeywords.sort((a, b) => b.relativeIndex - a.relativeIndex);

      const closestBefore = beforeKeywords[0];

      // PROVJERA: Ako postoji sljedeći PIB, provjeri da li je keyword BLIŽI NJEMU
      // Keyword koji je između trenutnog i sljedećeg PIB-a pripada sljedećem ako je bliži njemu
      if (nextPibIndex !== null && closestBefore.absoluteIndex < nextPibIndex) {
        const distanceFromCurrent = pibIndex - closestBefore.absoluteIndex;
        const distanceFromNext = nextPibIndex - closestBefore.absoluteIndex;

        // Ako je keyword bliži sljedećem PIB-u, skipuj ga (pripada sljedećem u BEFORE window-u)
        if (distanceFromNext < distanceFromCurrent) {
          // Ne koristi ovaj keyword - nastavi sa AFTER proverom ili UNKNOWN
        } else {
          // Keyword je bliži trenutnom PIB-u, koristi ga
          return {
            position: closestBefore.type,
            context: text.substring(
              beforeStart,
              Math.min(text.length, pibIndex + pibLength + 20)
            ),
            direction: "BEFORE",
            keywordPosition: closestBefore.absoluteIndex,
            keyword: closestBefore.keyword,
          };
        }
      } else {
        // Nema sljedećeg PIB-a ili keyword je poslije sljedećeg - koristi ga
        return {
          position: closestBefore.type,
          context: text.substring(
            beforeStart,
            Math.min(text.length, pibIndex + pibLength + 20)
          ),
          direction: "BEFORE",
          keywordPosition: closestBefore.absoluteIndex,
          keyword: closestBefore.keyword,
        };
      }
    }

    // 2. Provjeri AFTER keywords (najbliži PIB-u = najmanji index)
    // ALI samo ako keyword nije između trenutnog i sljedećeg PIB-a
    if (afterKeywords.length > 0) {
      // Sortiraj od najbližeg (najmanji index u after tekstu)
      afterKeywords.sort((a, b) => a.relativeIndex - b.relativeIndex);

      const closestAfter = afterKeywords[0];

      // Ako postoji sljedeći PIB, provjeri da li keyword pripada njemu
      // Keyword između dva PIB-a pripada SLJEDEĆEM (u njegovom BEFORE window-u)
      const shouldSkipAfterKeyword =
        nextPibIndex !== null && closestAfter.absoluteIndex < nextPibIndex;

      if (!shouldSkipAfterKeyword) {
        return {
          position: closestAfter.type,
          context: text.substring(Math.max(0, pibIndex - 20), afterEnd),
          direction: "AFTER",
          keywordPosition: closestAfter.absoluteIndex,
          keyword: closestAfter.keyword,
        };
      }
    }

    // 3. Nije pronađen keyword - UNKNOWN
    return {
      position: "UNKNOWN",
      context: text.substring(
        Math.max(0, pibIndex - 100),
        Math.min(text.length, pibIndex + pibLength + 100)
      ),
      direction: "NONE",
      keywordPosition: null,
      keyword: null,
    };
  }

  /**
   * Pronalazi sve neiskorišćene keywords u danom tekstu
   *
   * NOVA IMPLEMENTACIJA: Koristi fleksibilno matching sa padežnim oblicima
   * Automatski matchuje: kupac, kupca, kupcu, dobavljač, dobavljača, dobavljaču, itd.
   *
   * Keyword liste se učitavaju iz documentPatterns.js - SINGLE SOURCE OF TRUTH
   *
   * @private
   * @param {string} text - Tekst za pretragu
   * @param {number} baseIndex - Početna pozicija teksta u odnosu na glavni dokument
   * @param {Set} usedKeywords - Set već iskorišćenih keyword pozicija
   * @returns {Array} - [{ keyword, type, relativeIndex, absoluteIndex, matchedVariant }]
   */
  _findAllKeywords(text, baseIndex, usedKeywords) {
    const foundKeywords = [];

    // Identifikuj koje riječi su "bazične" (nominativ) - kratke, jednostavne, bez dodatnih znakova
    // Ove riječi će koristiti fleksibilno matching (automatski generiše sve padežne oblike)
    const isBaseWord = (word) => {
      const normalized = word.toLowerCase();
      // Bazična riječ: jednočlana, kratka (<15 chars), nema razmake, nema "pib" prefix
      return (
        normalized.length < 15 &&
        !normalized.includes(" ") &&
        !normalized.includes("pib") &&
        !normalized.includes("supplier") &&
        !normalized.includes("customer") &&
        !normalized.includes("buyer") &&
        !normalized.includes("from") &&
        !normalized.includes("to")
      );
    };

    // ISSUER keywords - primijeni fleksibilno matching na bazične riječi
    for (const keyword of PIB_CONTEXT_KEYWORDS.issuer) {
      if (isBaseWord(keyword)) {
        // Koristi fleksibilno matching - pronađi sve padežne oblike
        const matches = findAllKeywordVariants(text, keyword);

        for (const match of matches) {
          const absoluteIndex = baseIndex + match.index;

          if (!usedKeywords.has(absoluteIndex)) {
            foundKeywords.push({
              keyword,
              matchedVariant: match.variant, // Koji oblik je pronađen (npr. "kupcu")
              type: "ISSUER",
              relativeIndex: match.index,
              absoluteIndex,
            });
          }
        }
      } else {
        // Za složenije keyword-ove (fraze, engleski, specifični oblici) - koristi tačno matching
        const lowerKeyword = keyword.toLowerCase();
        const regex = new RegExp(
          `(?<![\\p{L}\\p{N}])${this._escapeRegex(
            lowerKeyword
          )}(?![\\p{L}\\p{N}])`,
          "giu"
        );
        let match;

        while ((match = regex.exec(text)) !== null) {
          const index = match.index;
          const absoluteIndex = baseIndex + index;

          if (!usedKeywords.has(absoluteIndex)) {
            foundKeywords.push({
              keyword,
              matchedVariant: match[0],
              type: "ISSUER",
              relativeIndex: index,
              absoluteIndex,
            });
          }
        }
      }
    }

    // RECEIVER keywords - ista logika
    for (const keyword of PIB_CONTEXT_KEYWORDS.receiver) {
      if (isBaseWord(keyword)) {
        // Fleksibilno matching za bazične riječi
        const matches = findAllKeywordVariants(text, keyword);

        for (const match of matches) {
          const absoluteIndex = baseIndex + match.index;

          if (!usedKeywords.has(absoluteIndex)) {
            foundKeywords.push({
              keyword,
              matchedVariant: match.variant,
              type: "RECEIVER",
              relativeIndex: match.index,
              absoluteIndex,
            });
          }
        }
      } else {
        // Tačno matching za složenije keyword-ove
        const lowerKeyword = keyword.toLowerCase();
        const regex = new RegExp(
          `(?<![\\p{L}\\p{N}])${this._escapeRegex(
            lowerKeyword
          )}(?![\\p{L}\\p{N}])`,
          "giu"
        );
        let match;

        while ((match = regex.exec(text)) !== null) {
          const index = match.index;
          const absoluteIndex = baseIndex + index;

          if (!usedKeywords.has(absoluteIndex)) {
            foundKeywords.push({
              keyword,
              matchedVariant: match[0],
              type: "RECEIVER",
              relativeIndex: index,
              absoluteIndex,
            });
          }
        }
      }
    }

    return foundKeywords;
  }

  /**
   * Deduplikacija PIB-ova - zadržava samo jedinstvene PIB-ove
   * Ako isti PIB ima različite pozicije, prioritet ima specifična (ISSUER/RECEIVER) nad UNKNOWN
   *
   * @private
   * @param {Array<Object>} pibs - Niz PIB objekata
   * @returns {Array<Object>} - Deduplikovani niz
   */
  _deduplicatePIBs(pibs) {
    const pibMap = new Map();

    for (const pibData of pibs) {
      const existing = pibMap.get(pibData.pib);

      if (!existing) {
        pibMap.set(pibData.pib, pibData);
      } else {
        // Ako postoji UNKNOWN, zamijeni sa specifičnom pozicijom
        if (existing.position === "UNKNOWN" && pibData.position !== "UNKNOWN") {
          pibMap.set(pibData.pib, pibData);
        }
      }
    }

    const deduplicatedPibs = Array.from(pibMap.values());

    // Smart pairing: Ako imamo tačno 2 PIB-a, pokuša "upariti" ISSUER i RECEIVER
    return this._smartPairPIBs(deduplicatedPibs);
  }

  /**
   * Smart Pairing logika za PIB-ove
   * Ako imamo 2 PIB-a i jedan ima specifičnu poziciju, drugi automatski dobija suprotnu
   *
   * @private
   * @param {Array<Object>} pibs - Deduplikovani PIB-ovi
   * @returns {Array<Object>} - PIB-ovi sa "smart paired" pozicijama
   */
  _smartPairPIBs(pibs) {
    // Smart pairing radi samo za tačno 2 PIB-a
    if (pibs.length !== 2) {
      return pibs;
    }

    const [pib1, pib2] = pibs;

    // Scenario 1: Jedan je ISSUER, drugi RECEIVER → već OK
    if (
      (pib1.position === "ISSUER" && pib2.position === "RECEIVER") ||
      (pib1.position === "RECEIVER" && pib2.position === "ISSUER")
    ) {
      return pibs;
    }

    // Scenario 2: Jedan je ISSUER, drugi UNKNOWN → UNKNOWN postaje RECEIVER
    if (pib1.position === "ISSUER" && pib2.position === "UNKNOWN") {
      return [
        pib1,
        {
          ...pib2,
          position: "RECEIVER",
          inferredPosition: true, // Flag da je pozicija zaključena, ne eksplicitna
        },
      ];
    }

    if (pib2.position === "ISSUER" && pib1.position === "UNKNOWN") {
      return [
        {
          ...pib1,
          position: "RECEIVER",
          inferredPosition: true,
        },
        pib2,
      ];
    }

    // Scenario 3: Jedan je RECEIVER, drugi UNKNOWN → UNKNOWN postaje ISSUER
    if (pib1.position === "RECEIVER" && pib2.position === "UNKNOWN") {
      return [
        pib1,
        {
          ...pib2,
          position: "ISSUER",
          inferredPosition: true,
        },
      ];
    }

    if (pib2.position === "RECEIVER" && pib1.position === "UNKNOWN") {
      return [
        {
          ...pib1,
          position: "ISSUER",
          inferredPosition: true,
        },
        pib2,
      ];
    }

    // Scenario 4: Oba su UNKNOWN → ostavljamo UNKNOWN (manual review)
    return pibs;
  }

  /**
   * Ekstraktuje brojeve računa iz teksta
   *
   * Podržava:
   * - Lokalni format: XXX-XXXXXXXXXXXX (npr. 540-000000000787106)
   * - IBAN format: ME + 2 cifre + 18 cifara (npr. ME25520042000000529729)
   *
   * @param {string} text - OCR tekst dokumenta
   * @returns {Array<Object>} - [{ account: string, format: 'LOCAL'|'IBAN', index: number }]
   */
  extractAccountNumbers(text) {
    if (!text || typeof text !== "string") {
      return [];
    }

    const accounts = [];

    // Provjeri lokalni format
    const localMatches = text.matchAll(LOCAL_ACCOUNT_PATTERN);
    for (const match of localMatches) {
      accounts.push({
        account: match[0],
        format: "LOCAL",
        index: match.index,
      });
    }

    // Provjeri IBAN format
    const ibanMatches = text.matchAll(IBAN_PATTERN);
    for (const match of ibanMatches) {
      accounts.push({
        account: match[0],
        format: "IBAN",
        index: match.index,
      });
    }

    // Sortiraj po poziciji u dokumentu
    return accounts.sort((a, b) => a.index - b.index);
  }

  /**
   * Pronalazi ključne riječi u tekstu
   *
   * @param {string} text - OCR tekst dokumenta
   * @param {Object} keywordGroups - Objekti sa grupama ključnih riječi
   *   Format: { groupName: ['keyword1', 'keyword2', ...], ... }
   * @returns {Object} - { groupName: { matches: number, keywords: [...], positions: [...] } }
   */
  findKeywords(text, keywordGroups) {
    if (!text || typeof text !== "string") {
      return {};
    }

    if (!keywordGroups || typeof keywordGroups !== "object") {
      return {};
    }

    const results = {};
    const lowerText = text.toLowerCase();

    for (const [groupName, keywords] of Object.entries(keywordGroups)) {
      if (!Array.isArray(keywords)) {
        continue;
      }

      const foundKeywords = [];
      const positions = [];

      for (const keyword of keywords) {
        const lowerKeyword = keyword.toLowerCase();
        const regex = new RegExp(this._escapeRegex(lowerKeyword), "gi");
        const matches = [...lowerText.matchAll(regex)];

        if (matches.length > 0) {
          foundKeywords.push(keyword);
          positions.push(
            ...matches.map((m) => ({
              keyword,
              index: m.index,
            }))
          );
        }
      }

      results[groupName] = {
        matches: foundKeywords.length,
        keywords: foundKeywords,
        positions: positions.sort((a, b) => a.index - b.index),
      };
    }

    return results;
  }

  /**
   * Escape special regex characters
   *
   * @private
   * @param {string} string - String za escape
   * @returns {string} - Escaped string
   */
  _escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /**
   * Analizira određenu sekciju dokumenta (npr. gornjih 20%)
   *
   * @param {string} text - Puni OCR tekst
   * @param {number} sectionPercent - Procenat dokumenta za analizu (0.0 - 1.0)
   * @returns {string} - Tekst iz određene sekcije
   */
  analyzeDocumentSection(text, sectionPercent = 0.3) {
    if (!text || typeof text !== "string") {
      return "";
    }

    if (sectionPercent <= 0 || sectionPercent > 1) {
      throw new Error("sectionPercent must be between 0.0 and 1.0");
    }

    const sectionLength = Math.floor(text.length * sectionPercent);
    return text.substring(0, sectionLength);
  }

  /**
   * Provjera da li dokument sadrži QR kod indikatore
   *
   * @param {string} text - OCR tekst dokumenta
   * @returns {boolean} - true ako je pronađen QR kod
   */
  hasQRCode(text) {
    if (!text || typeof text !== "string") {
      return false;
    }

    // Provjeri QR kod pattern (kreiraj novi regex da izbjegneš lastIndex problem)
    const qrPattern = new RegExp(QR_CODE_PATTERN.source, QR_CODE_PATTERN.flags);
    const hasQRPattern = qrPattern.test(text);

    // Provjeri QR URL pattern
    const qrUrlPattern = new RegExp(
      QR_URL_PATTERN.source,
      QR_URL_PATTERN.flags
    );
    const hasQRURL = qrUrlPattern.test(text);

    return hasQRPattern || hasQRURL;
  }

  /**
   * Normalizuje tekst - uklanja višestruke spaces, newlines, itd.
   *
   * @param {string} text - Sirovi OCR tekst
   * @returns {string} - Normalizovani tekst
   */
  normalizeText(text) {
    if (!text || typeof text !== "string") {
      return "";
    }

    return text
      .replace(/\r\n/g, "\n") // Unified line endings
      .replace(/\n{3,}/g, "\n\n") // Max 2 consecutive newlines
      .replace(/[ \t]{2,}/g, " ") // Multiple spaces to single space
      .trim();
  }
}

// Export singleton instance
module.exports = new OCRExtractionService();
