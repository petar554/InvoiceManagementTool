/**
 * Unit Tests for OCRExtractionService
 *
 * @module OCRExtractionService.test
 */

const OCRExtractionService = require("../../services/ocr/OCRExtractionService");
const fs = require("fs");
const path = require("path");

describe("OCRExtractionService", () => {
  describe("extractPIBs()", () => {
    test("should extract PIBs from text", () => {
      const text =
        "Izdavalac: Firma ABC, PIB: 02987654. Primalac: Firma XYZ, PIB: 03456789.";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(2);
      expect(result[0].pib).toBe("02987654");
      expect(result[1].pib).toBe("03456789");
    });

    test("should determine ISSUER position from context", () => {
      const text = "DOBAVLJAČ\nFirma ABC\nPIB: 02987654\nAdresa: Podgorica";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(1);
      expect(result[0].position).toBe("ISSUER");
    });

    test("should determine RECEIVER position from context", () => {
      const text = "KUPAC\nFirma XYZ\nPIB: 03456789\nAdresa: Nikšić";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(1);
      expect(result[0].position).toBe("RECEIVER");
    });

    test("should handle UNKNOWN position when context is ambiguous", () => {
      const text = "Neki random tekst sa PIB: 02987654 bez konteksta";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(1);
      expect(result[0].position).toBe("UNKNOWN");
    });

    test("should deduplicate PIBs", () => {
      const text =
        "Izdavalac PIB: 02987654. Neki tekst. PIB izdavaoca je 02987654 opet.";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(1);
      expect(result[0].pib).toBe("02987654");
    });

    test("should prefer specific position over UNKNOWN when deduplicating", () => {
      const text = "PIB: 02987654. Kasnije: Izdavalac PIB 02987654.";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(1);
      expect(result[0].position).toBe("ISSUER");
    });

    test("should return empty array for invalid input", () => {
      expect(OCRExtractionService.extractPIBs(null)).toEqual([]);
      expect(OCRExtractionService.extractPIBs(undefined)).toEqual([]);
      expect(OCRExtractionService.extractPIBs("")).toEqual([]);
    });

    test("should not match numbers with wrong length", () => {
      const text = "Broj: 1234567 (7 cifara), 123456789 (9 cifara)";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(0);
    });

    test("should smart pair: ISSUER + UNKNOWN → ISSUER + RECEIVER", () => {
      // Test case: Prvi PIB ima ISSUER keyword, drugi PIB NEMA keyword (bez KUPAC)
      const text = `FAKTURA BR: 123/2025
          DOBAVLJAČ:
          Firma ABC d.o.o.
          PIB: 02987654
          Adresa: Podgorica

          Firma XYZ d.o.o.
          PIB: 03456789
          Adresa: Nikšić`;

      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(2);

      const issuer = result.find((p) => p.pib === "02987654");
      const receiver = result.find((p) => p.pib === "03456789");

      expect(issuer.position).toBe("ISSUER");
      expect(receiver.position).toBe("RECEIVER");
      // Prvi je explicit, drugi je inferred jer nema keyword
      expect(issuer.inferredPosition).toBeUndefined();
      expect(receiver.inferredPosition).toBeTruthy();
    });

    test("should smart pair: RECEIVER + UNKNOWN → RECEIVER + ISSUER", () => {
      // Test case: Prvi PIB NEMA keyword, drugi PIB ima RECEIVER keyword
      const text = `FAKTURA
                    Firm A
                    PIB: 02987654

                    KUPAC:
                    Firma B d.o.o.
                    PIB: 03456789`;

      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(2);

      const receiver = result.find((p) => p.pib === "03456789");
      const issuer = result.find((p) => p.pib === "02987654");

      expect(receiver.position).toBe("RECEIVER");
      expect(issuer.position).toBe("ISSUER");
      // Prvi PIB je inferred jer nema keyword
      expect(issuer.inferredPosition).toBeTruthy();
      expect(receiver.inferredPosition).toBeUndefined();
    });

    test("should smart pair: UNKNOWN + ISSUER → RECEIVER + ISSUER", () => {
      // Test case: Prvi PIB NEMA keyword, drugi PIB ima ISSUER keyword
      const text = `FAKTURA
        Firma A
        PIB: 02987654

        DOBAVLJAČ:
        Firma B d.o.o.
        PIB: 03456789`;

      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(2);

      const receiver = result.find((p) => p.pib === "02987654");
      const issuer = result.find((p) => p.pib === "03456789");

      expect(receiver.position).toBe("RECEIVER");
      expect(receiver.inferredPosition).toBeTruthy();
      expect(issuer.position).toBe("ISSUER");
      expect(issuer.inferredPosition).toBeUndefined();
    });
    test("should NOT smart pair: both UNKNOWN remain UNKNOWN", () => {
      const text = "Prvi PIB: 02987654. Drugi PIB: 03456789.";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(2);
      expect(result[0].position).toBe("UNKNOWN");
      expect(result[1].position).toBe("UNKNOWN");
    });

    //     test("should NOT smart pair: already correctly paired", () => {
    //       const text = `DOBAVLJAČ: Firma A, PIB: 02987654

    // KUPAC: Firma B, PIB: 03456789`;

    //       const result = OCRExtractionService.extractPIBs(text);

    //       expect(result).toHaveLength(2);

    //       const issuer = result.find((p) => p.pib === "02987654");
    //       const receiver = result.find((p) => p.pib === "03456789");

    //       expect(issuer.position).toBe("ISSUER");
    //       expect(receiver.position).toBe("RECEIVER");
    //       // Oba su explicit, ne inferred
    //       expect(issuer.inferredPosition).toBeUndefined();
    //       expect(receiver.inferredPosition).toBeUndefined();
    //     });
    test("should NOT smart pair: more than 2 PIBs", () => {
      const text = "Izdavalac: 02987654. Kupac: 03456789. Treći: 04567890.";
      const result = OCRExtractionService.extractPIBs(text);

      expect(result).toHaveLength(3);
      // Ne smije mijenjati pozicije kad ima 3+ PIB-ova
    });
  });

  describe("extractAccountNumbers()", () => {
    test("should extract local account number format", () => {
      const text = "Broj računa: 540-000000000787106";
      const result = OCRExtractionService.extractAccountNumbers(text);

      expect(result).toHaveLength(1);
      expect(result[0].account).toBe("540-000000000787106");
      expect(result[0].format).toBe("LOCAL");
    });

    test("should extract IBAN format", () => {
      const text = "IBAN: ME25520042000000529729";
      const result = OCRExtractionService.extractAccountNumbers(text);

      expect(result).toHaveLength(1);
      expect(result[0].account).toBe("ME25520042000000529729");
      expect(result[0].format).toBe("IBAN");
    });

    test("should extract both formats from same text", () => {
      const text = "Lokalni: 540-000000000787106, IBAN: ME25520042000000529729";
      const result = OCRExtractionService.extractAccountNumbers(text);

      expect(result).toHaveLength(2);
      expect(result[0].format).toBe("LOCAL");
      expect(result[1].format).toBe("IBAN");
    });

    test("should return empty array for invalid input", () => {
      expect(OCRExtractionService.extractAccountNumbers(null)).toEqual([]);
      expect(OCRExtractionService.extractAccountNumbers("")).toEqual([]);
    });

    test("should sort accounts by position in document", () => {
      const text = "Prvi: ME25520042000000529729. Drugi: 540-000000000787106.";
      const result = OCRExtractionService.extractAccountNumbers(text);

      expect(result).toHaveLength(2);
      expect(result[0].format).toBe("IBAN"); // Pojavljuje se prvi
      expect(result[1].format).toBe("LOCAL");
    });
  });

  describe("findKeywords()", () => {
    test("should find keywords from multiple groups", () => {
      const text = "Ovo je FAKTURA sa PDV-om.";
      const keywordGroups = {
        primary: ["FAKTURA", "INVOICE"],
        secondary: ["PDV", "VAT"],
      };

      const result = OCRExtractionService.findKeywords(text, keywordGroups);

      expect(result.primary.matches).toBe(1);
      expect(result.primary.keywords).toContain("FAKTURA");
      expect(result.secondary.matches).toBe(1);
      expect(result.secondary.keywords).toContain("PDV");
    });

    test("should be case-insensitive", () => {
      const text = "faktura FAKTURA Faktura";
      const keywordGroups = { test: ["FAKTURA"] };

      const result = OCRExtractionService.findKeywords(text, keywordGroups);

      expect(result.test.positions).toHaveLength(3);
    });

    test("should handle special regex characters", () => {
      const text = "Iznos: 1.234,56 €";
      const keywordGroups = { amount: ["€", "$"] };

      const result = OCRExtractionService.findKeywords(text, keywordGroups);

      expect(result.amount.matches).toBe(1);
      expect(result.amount.keywords).toContain("€");
    });

    test("should return empty object for invalid input", () => {
      expect(OCRExtractionService.findKeywords(null, {})).toEqual({});
      expect(OCRExtractionService.findKeywords("test", null)).toEqual({});
    });

    test("should include positions of found keywords", () => {
      const text = "FAKTURA broj 123. FAKTURA duplikat.";
      const keywordGroups = { test: ["FAKTURA"] };

      const result = OCRExtractionService.findKeywords(text, keywordGroups);

      expect(result.test.positions).toHaveLength(2);
      expect(result.test.positions[0].keyword).toBe("FAKTURA");
      expect(result.test.positions[0].index).toBe(0);
    });
  });

  describe("analyzeDocumentSection()", () => {
    test("should extract top 30% of document", () => {
      const text = "A".repeat(100);
      const result = OCRExtractionService.analyzeDocumentSection(text, 0.3);

      expect(result.length).toBe(30);
    });

    test("should extract top 20% of document", () => {
      const text = "B".repeat(100);
      const result = OCRExtractionService.analyzeDocumentSection(text, 0.2);

      expect(result.length).toBe(20);
    });

    test("should throw error for invalid percentage", () => {
      const text = "Test text";

      expect(() =>
        OCRExtractionService.analyzeDocumentSection(text, 0)
      ).toThrow();
      expect(() =>
        OCRExtractionService.analyzeDocumentSection(text, 1.5)
      ).toThrow();
      expect(() =>
        OCRExtractionService.analyzeDocumentSection(text, -0.1)
      ).toThrow();
    });

    test("should return empty string for invalid input", () => {
      expect(OCRExtractionService.analyzeDocumentSection(null, 0.3)).toBe("");
      expect(OCRExtractionService.analyzeDocumentSection("", 0.3)).toBe("");
    });

    test("should use default 30% if not specified", () => {
      const text = "C".repeat(100);
      const result = OCRExtractionService.analyzeDocumentSection(text);

      expect(result.length).toBe(30);
    });
  });

  describe("hasQRCode()", () => {
    test("should detect QR kod keyword", () => {
      const text = "FAKTURA broj 123\nQR KOD za verifikaciju";
      const result = OCRExtractionService.hasQRCode(text);

      expect(result).toBe(true);
    });

    test("should detect QR CODE keyword", () => {
      const text = "Invoice #123\nQR CODE for verification";
      const result = OCRExtractionService.hasQRCode(text);

      expect(result).toBe(true);
    });

    test("should detect SUF URL", () => {
      const text = "Verifikacija: https://suf.tax.gov.me/verify/abc123";
      const result = OCRExtractionService.hasQRCode(text);

      expect(result).toBe(true);
    });

    test("should return false when no QR indicators found", () => {
      const text = "Obična faktura bez dodatnih podataka";
      const result = OCRExtractionService.hasQRCode(text);

      expect(result).toBe(false);
    });

    test("should be case-insensitive", () => {
      const text = "qr kod VERIFIKUJ";
      const result = OCRExtractionService.hasQRCode(text);

      expect(result).toBe(true);
    });

    test("should return false for invalid input", () => {
      expect(OCRExtractionService.hasQRCode(null)).toBe(false);
      expect(OCRExtractionService.hasQRCode("")).toBe(false);
    });
  });

  describe("normalizeText()", () => {
    test("should normalize line endings", () => {
      const text = "Line1\r\nLine2\r\nLine3";
      const result = OCRExtractionService.normalizeText(text);

      expect(result).toBe("Line1\nLine2\nLine3");
    });

    test("should reduce multiple newlines to max 2", () => {
      const text = "Line1\n\n\n\n\nLine2";
      const result = OCRExtractionService.normalizeText(text);

      expect(result).toBe("Line1\n\nLine2");
    });

    test("should reduce multiple spaces to single space", () => {
      const text = "Word1    Word2     Word3";
      const result = OCRExtractionService.normalizeText(text);

      expect(result).toBe("Word1 Word2 Word3");
    });

    test("should trim whitespace", () => {
      const text = "   Centered text   ";
      const result = OCRExtractionService.normalizeText(text);

      expect(result).toBe("Centered text");
    });

    test("should return empty string for invalid input", () => {
      expect(OCRExtractionService.normalizeText(null)).toBe("");
      expect(OCRExtractionService.normalizeText("")).toBe("");
    });
  });

  describe("extractTextFromPDF()", () => {
    test("should throw error for non-buffer input", async () => {
      await expect(
        OCRExtractionService.extractTextFromPDF("not a buffer")
      ).rejects.toThrow("Invalid input: buffer is required");
    });

    test("should throw error for corrupted PDF", async () => {
      const corruptedBuffer = Buffer.from("This is not a PDF");
      await expect(
        OCRExtractionService.extractTextFromPDF(corruptedBuffer)
      ).rejects.toThrow("PDF extraction failed");
    });

    // Note: Real PDF testing će biti u integration testovima
  });

  describe("extractTextFromDOCX()", () => {
    test("should throw error for non-buffer input", async () => {
      await expect(
        OCRExtractionService.extractTextFromDOCX("not a buffer")
      ).rejects.toThrow("Invalid input: buffer is required");
    });

    test("should throw error for corrupted DOCX", async () => {
      const corruptedBuffer = Buffer.from("This is not a DOCX");
      await expect(
        OCRExtractionService.extractTextFromDOCX(corruptedBuffer)
      ).rejects.toThrow("DOCX extraction failed");
    });

    // Note: Real DOCX testing će biti u integration testovima
  });
});
