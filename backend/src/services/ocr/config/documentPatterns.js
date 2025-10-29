/**
 * Document Classification Patterns & Keywords
 *
 * Sadrži sve regex pattern-e i ključne riječi za klasifikaciju dokumenata
 * Organizovano po tipu dokumenta i namjeni
 */

// ============================================================================
// REGEX PATTERNS
// ============================================================================

/**
 * PIB Pattern (Poreski Identifikacioni Broj)
 * Format: 8 cifara
 * Primjer: 02987654, 12345678
 */
const PIB_PATTERN = /\b\d{8}\b/g;

/**
 * Local Account Number Pattern (Crna Gora format)
 * Format: XXX-XXXXXXXXXXXX (3 cifre - 12 cifara)
 * Primjer: 540-000000000787106
 */
const LOCAL_ACCOUNT_PATTERN = /\b\d{3}-\d{12}\b/g;

/**
 * IBAN Account Number Pattern (Crna Gora)
 * Format: ME + 2 cifre + 18 cifara
 * Primjer: ME25520042000000529729
 */
const IBAN_PATTERN = /\bME\d{2}\d{18}\b/g;

/**
 * Email Pattern
 * Za ekstrakciju email adresa iz dokumenta
 */
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;

/**
 * Date Patterns (različiti formati)
 * DD.MM.YYYY, DD/MM/YYYY, YYYY-MM-DD
 */
const DATE_PATTERNS = [
  /\b\d{2}\.\d{2}\.\d{4}\b/g, // 29.10.2025
  /\b\d{2}\/\d{2}\/\d{4}\b/g, // 29/10/2025
  /\b\d{4}-\d{2}-\d{2}\b/g, // 2025-10-29
];

/**
 * Amount Pattern (novčani iznosi)
 * Format: broj sa decimalama i valutom
 * Primjer: 1.234,56 €, 1,234.56 EUR
 */
const AMOUNT_PATTERN =
  /\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?\s*(?:€|EUR|USD|\$)\b/g;

/**
 * QR Code Pattern
 * Detekcija QR koda u dokumentu - jake indikacije da se radi o fakturi
 * QR kodovi često ostavljaju specifične tragove nakon OCR-a:
 * - Base64 encoded strings
 * - URLs (https://suf.tax.gov.me/...)
 * - Specifični markeri kao "QR", "QR CODE", "VERIFY"
 */
const QR_CODE_PATTERN =
  /\b(?:QR\s*KOD|QR\s*CODE|VERIFIKUJ|VERIFY|PROVJERI)\b/gi;

/**
 * QR URL Pattern (Poreska uprava QR link)
 * Format: https://suf.tax.gov.me/... ili slični linkovi za verifikaciju
 */
const QR_URL_PATTERN =
  /https?:\/\/(?:suf\.tax\.gov\.me|verifikacija|verification)/gi;

// ============================================================================
// DOCUMENT TYPE KEYWORDS
// ============================================================================

/**
 * Ključne riječi za FAKTURU
 * Organizovane po sekcijama za različite nivoe confidence-a
 */
const INVOICE_KEYWORDS = {
  // Primarne riječi - jaka indikacija fakture (pronađene u gornjih 30%)
  primary: [
    "FAKTURA",
    "INVOICE",
    "RAČUN",
    "BROJ FAKTURE",
    "INVOICE NUMBER",
    "FAKTURA BROJ",
  ],

  // Sekundarne riječi - PDV i ostalo
  secondary: [
    "PDV",
    "VAT",
    "POREZ",
    "TAX",
    "OSNOVICA",
    "PORESKA OSNOVICA",
    "UKUPNO ZA PLAĆANJE",
    "IZNOS ZA PLAĆANJE",
    "TOTAL AMOUNT",
    "DATUM IZDAVANJA",
    "DATUM DOSPIJEĆA",
    "DUE DATE",
  ],

  // QR kod indikatori - jako specifični za fakture
  qrCode: [
    "QR KOD",
    "QR CODE",
    "VERIFIKUJ",
    "VERIFY",
    "PROVJERI",
    "VERIFICIRAJ",
    "SUF", // Sistem Upravništva Fiskalnim
    "FISKALNI",
    "FISCAL",
  ],

  // Riječi za određivanje PIB-a izdavaoca vs primaoca
  issuer: [
    "IZDAVALAC",
    "DOBAVLJAČ",
    "PRODAVAC",
    "PLATILAC",
    "SUPPLIER",
    "SELLER",
    "FROM",
  ],

  receiver: [
    "PRIMALAC",
    "KUPAC",
    "NARUČILAC",
    "BUYER",
    "CUSTOMER",
    "TO",
    "BILL TO",
  ],
};

/**
 * Ključne riječi za IZVOD (Bank Statement)
 */
const BANK_STATEMENT_KEYWORDS = {
  // Primarne riječi - jaka indikacija izvoda
  primary: [
    "IZVOD",
    "IZVOD PROMETA",
    "BANK STATEMENT",
    "STATEMENT OF ACCOUNT",
    "PREGLED PROMETA",
    "ACCOUNT STATEMENT",
  ],

  // Sekundarne riječi - specifični termini za izvode
  secondary: [
    "PRETHODNO STANJE",
    "NOVO STANJE",
    "POCETNO STANJE",
    "STARO STANJE",
    "PREVIOUS BALANCE",
    "NEW BALANCE",
    "PROMET U KORIST",
    "PROMET NA TERET",
    "CREDIT",
    "DEBIT",
    "ZADUŽENJE",
    "ODOBRENJE",
  ],

  // Nazivi banaka u Crnoj Gori
  banks: [
    "ERSTE BANK",
    "ERSTE",
    "CKB",
    "CRNOGORSKA KOMERCIJALNA BANKA",
    "HIPOTEKARNA BANKA",
    "HIPOTEKARNA",
    "LOVĆEN BANKA",
    "ZAPAD BANKA",
    "ADRIATIC BANK",
    "NLB BANKA",
    "UNIVERSAL CAPITAL BANK",
  ],
};

/**
 * Ključne riječi za UGOVOR (Contract)
 */
const CONTRACT_KEYWORDS = {
  // Primarne riječi - jako specifične za ugovore
  primary: [
    "UGOVOR",
    "CONTRACT",
    "SPORAZUM",
    "AGREEMENT",
    "ANEKS UGOVORA",
    "AMENDMENT",
  ],

  // Sekundarne riječi - pravni termini
  secondary: [
    "UGOVORNE STRANKE",
    "CONTRACTING PARTIES",
    "ČLAN",
    "ARTICLE",
    "STAV",
    "PARAGRAPH",
    "PREDMET UGOVORA",
    "SUBJECT OF CONTRACT",
    "OBAVEZE",
    "OBLIGATIONS",
    "PRAVA",
    "RIGHTS",
    "RASKID",
    "TERMINATION",
  ],

  // Potpisi i pečati
  signatures: [
    "POTPIS",
    "SIGNATURE",
    "PEČAT",
    "STAMP",
    "OVLAŠĆENO LICE",
    "AUTHORIZED PERSON",
  ],
};

// ============================================================================
// CONTEXT ANALYSIS KEYWORDS
// ============================================================================

/**
 * Ključne riječi za kontekstualnu analizu PIB-a
 * Pomoću ovih riječi određujemo da li je PIB izdavaoca ili primaoca
 */
const PIB_CONTEXT_KEYWORDS = {
  issuer: [
    "izdavalac",
    "dobavljač",
    "prodavac",
    "platilac",
    "supplier",
    "from",
    "pib izdavaoca",
    "pib dobavljača",
  ],

  receiver: [
    "primalac",
    "kupac",
    "naručilac",
    "buyer",
    "customer",
    "to",
    "pib primaoca",
    "pib kupca",
  ],
};

// ============================================================================
// FILENAME PATTERNS
// ============================================================================

/**
 * Pattern-i u nazivima fajlova koji mogu ukazati na tip dokumenta
 */
const FILENAME_INDICATORS = {
  invoice: [
    "faktura",
    "invoice",
    "račun",
    "racun",
    "otpremnica",
    "racun-otpremnica",
    "račun-otpremnica",
    "bill",
  ],

  statement: ["izvod", "statement", "promet", "account"],

  contract: ["ugovor", "contract", "sporazum", "agreement", "aneks"],
};

// ============================================================================
// EXPORT
// ============================================================================

module.exports = {
  // Regex patterns
  PIB_PATTERN,
  LOCAL_ACCOUNT_PATTERN,
  IBAN_PATTERN,
  EMAIL_PATTERN,
  DATE_PATTERNS,
  AMOUNT_PATTERN,
  QR_CODE_PATTERN,
  QR_URL_PATTERN,

  // Document type keywords
  INVOICE_KEYWORDS,
  BANK_STATEMENT_KEYWORDS,
  CONTRACT_KEYWORDS,

  // Context analysis
  PIB_CONTEXT_KEYWORDS,

  // Filename indicators
  FILENAME_INDICATORS,
};
