/**
 * Classification Rules & Confidence Scoring
 *
 * Definira pravila za confidence scoring prema CLASSIFICATION_SYSTEM_v1.md
 * Sve vrijednosti su konfigurisane ovdje za laku modifikaciju
 */

// ============================================================================
// GLOBAL THRESHOLDS
// ============================================================================

/**
 * Minimalni confidence za automatsku klasifikaciju
 * Ako je confidence < 0.80, dokument ide na manual review
 */
const MINIMUM_CONFIDENCE_THRESHOLD = 0.8;

/**
 * Threshold za ambiguity detection
 * Ako dva tipa imaju razliku u confidence < 0.10, ide na manual review
 */
const AMBIGUITY_THRESHOLD = 0.1;

/**
 * Minimum broj ključnih riječi potreban za detekciju tipa
 */
const MINIMUM_KEYWORD_MATCHES = 1;

// ============================================================================
// DOCUMENT SECTION WEIGHTS
// ============================================================================

/**
 * Težine za različite sekcije dokumenta
 * Gornji dio dokumenta ima veću važnost za klasifikaciju
 */
const SECTION_WEIGHTS = {
  top20Percent: 1.5, // Prvi 20% teksta - najvažniji (header)
  top30Percent: 1.3, // Prvi 30% teksta
  top50Percent: 1.1, // Prvi 50% teksta
  fullDocument: 1.0, // Cijeli dokument - osnovna težina
};

// ============================================================================
// INVOICE CLASSIFICATION RULES
// ============================================================================

/**
 * Pravila za klasifikaciju FAKTURE
 *
 * OSNOVI INDIKATORI (combining logic):
 * - baseConfidence (ključna riječ pronađena): 20%
 * - qrCodeFound (QR kod detektovan): 40%
 * - bothPIBsFound (izdavalac + primalac PIB): dodaje se na base
 * - typeIdentified (ulazna/izlazna određena): dodaje se na base
 *
 * BONUS (dodaje se na total):
 * - multiplePDVKeywords (≥3 PDV riječi): +5%
 *
 * SCORING PRIMJERI:
 * 1. Ključna riječ (20%) + QR (40%) + PIB-ovi + Tip = 20% + 40% + bodovi = 60%+ base + bodovi
 * 2. QR (40%) + PIB-ovi + Tip = 40% + bodovi
 * 3. Ključna riječ (20%) + PIB-ovi + Tip + PDV = 20% + bodovi + 5%
 *
 * CILJ: Kombinacija indikatora treba dati ≥80% za automatsku klasifikaciju
 */
const INVOICE_RULES = {
  // Osnovni confidence za pronađenu ključnu riječ iz primary liste
  baseConfidence: 0.2, // 20%

  // QR kod - jak osnovi indikator moderne fakture
  qrCodeFound: 0.4, // 40%

  // PIB-ovi pronađeni (izdavalac + primalac)
  bothPIBsFound: 0.1, // +10%

  // Tip fakture određen (ulazna/izlazna)
  typeIdentified: 0.1, // +10%

  // Bonus za ≥3 PDV-related ključne riječi
  multiplePDVKeywords: {
    threshold: 3, // Minimum broj PDV riječi
    bonus: 0.05, // +5%
  },

  // Bonus za pronalaženje u filename-u
  filenameMatch: 0.05, // +5%

  // Minimum broj ključnih riječi iz primary liste
  minimumPrimaryKeywords: 1,

  // Sekcija dokumenta za pretragu primarnih riječi
  primaryKeywordSection: 0.3, // Gornjih 30%
};

// ============================================================================
// BANK STATEMENT CLASSIFICATION RULES
// ============================================================================

/**
 * Pravila za klasifikaciju IZVODA
 *
 * Base Confidence: 75%
 * + Podaci o banci u gornjih 20%: +5% → 80%
 * + Riječ "BANKA" pronađena: +5% → 85%
 * + Tačno 1 PIB: +2% → 87%
 */
const BANK_STATEMENT_RULES = {
  // Početni confidence ako je pronađena bar 1 ključna riječ
  baseConfidence: 0.75,

  // Bonus za pronađen naziv banke u gornjih 20%
  bankNameFound: {
    bonus: 0.05,
    section: 0.2, // Gornjih 20% dokumenta
  },

  // Bonus za riječ "BANKA" bilo gdje u dokumentu
  bankWordFound: 0.05,

  // Bonus za tačno 1 PIB (vlasnik računa)
  exactlyOnePIB: 0.02,

  // Bonus za pronađen broj računa
  accountNumberFound: 0.03,

  // Bonus za pronalaženje u filename-u
  filenameMatch: 0.05,

  // Minimum broj ključnih riječi iz primary liste
  minimumPrimaryKeywords: 1,

  // Sekcija dokumenta za pretragu primarnih riječi
  primaryKeywordSection: 0.3, // Gornjih 30%
};

// ============================================================================
// CONTRACT CLASSIFICATION RULES
// ============================================================================

/**
 * Pravila za klasifikaciju UGOVORA
 *
 * Base Confidence: 90%
 * + PIB pronađen: +5% → 95%
 */
const CONTRACT_RULES = {
  // Početni confidence ako je pronađena bar 1 ključna riječ
  baseConfidence: 0.9,

  // Bonus za pronađen PIB
  pibFound: 0.05,

  // Bonus za pronađene potpise/pečate
  signaturesFound: 0.02,

  // Bonus za pronalaženje u filename-u
  filenameMatch: 0.03,

  // Minimum broj ključnih riječi iz primary liste
  minimumPrimaryKeywords: 1,

  // Sekcija dokumenta za pretragu primarnih riječi
  primaryKeywordSection: 0.5, // Gornjih 50% (ugovori su duži)
};

// ============================================================================
// CLIENT IDENTIFICATION RULES
// ============================================================================

/**
 * Pravila za identifikaciju klijenta
 */
const CLIENT_IDENTIFICATION_RULES = {
  // Confidence scores za različite metode matching-a
  matchConfidence: {
    PIB: 1.0, // Perfektan match po PIB-u
    ACCOUNT_NUMBER: 0.98, // Gotovo perfektan match po broju računa
    EMAIL_DOMAIN: 0.85, // Dobar match po email domenu
    FUZZY_NAME_HIGH: 0.9, // Visok fuzzy match (>0.90)
    FUZZY_NAME_MEDIUM: 0.75, // Srednji fuzzy match (0.80-0.90)
    FUZZY_NAME_LOW: 0.65, // Nizak fuzzy match (0.70-0.80)
  },

  // Fuzzy matching thresholds
  fuzzyMatch: {
    highConfidence: 0.9, // Automatski prihvaćen match
    mediumConfidence: 0.8, // Suggestions + manual review
    lowConfidence: 0.7, // Granica ispod koje se odbacuje
  },

  // PIB context window sizes (directional analysis)
  pibContextWindow: {
    before: 150, // Karakteri PRIJE PIB-a (header sekcija - prioritet)
    after: 50, // Karakteri POSLIJE PIB-a (inline labele - fallback)
  },

  // Account number validation
  accountNumberMinLength: 15, // XXX-XXXXXXXXXXXX = 16 chars
};

// ============================================================================
// MANUAL REVIEW TRIGGERS
// ============================================================================

/**
 * Uslovi koji automatski aktiviraju manual review
 */
const MANUAL_REVIEW_TRIGGERS = {
  // Nizak confidence score
  lowConfidence: MINIMUM_CONFIDENCE_THRESHOLD,

  // Ambiguous tip dokumenta (2 tipa sa sličnim confidence-om)
  ambiguousType: AMBIGUITY_THRESHOLD,

  // Više od X PIB-ova pronađeno (nejasno koji je relevantan)
  tooManyPIBs: 4,

  // Klijent nije pronađen ni jednom metodom
  clientNotFound: true,

  // Multiple clients sa istim email domenom
  multipleEmailMatches: true,

  // Corrupted ili nečitljiv OCR tekst
  ocrTextTooShort: 100, // Minimum karaktera u OCR tekstu
};

// ============================================================================
// PERFORMANCE TARGETS
// ============================================================================

/**
 * Performance target-i za monitoring
 */
const PERFORMANCE_TARGETS = {
  ocrExtractionTime: 2000, // ms - za PDF do 10 stranica
  classificationTime: 500, // ms
  clientIdentificationTime: 200, // ms
  totalProcessingTime: 3000, // ms

  maxPDFPages: 20, // Maximum stranica za OCR
  maxFileSize: 10 * 1024 * 1024, // 10 MB
};

// ============================================================================
// EXPORT
// ============================================================================

module.exports = {
  // Global thresholds
  MINIMUM_CONFIDENCE_THRESHOLD,
  AMBIGUITY_THRESHOLD,
  MINIMUM_KEYWORD_MATCHES,

  // Section weights
  SECTION_WEIGHTS,

  // Document type rules
  INVOICE_RULES,
  BANK_STATEMENT_RULES,
  CONTRACT_RULES,

  // Client identification
  CLIENT_IDENTIFICATION_RULES,

  // Manual review
  MANUAL_REVIEW_TRIGGERS,

  // Performance
  PERFORMANCE_TARGETS,
};
