/**
 * Integration Test: OCRExtractionService sa realnim PDF dokumentima
 *
 * Testira KORAK 2 implementaciju sa pravim PDF fajlovima umjesto mock podataka.
 * Samostalni modul koji se može pokrenuti nezavisno od ostatka sistema.
 */

const fs = require("fs");
const path = require("path");
const OCRExtractionService = require("./src/services/ocr/OCRExtractionService");

// for better console output
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  red: "\x1b[31m",
};

function log(color, label, message) {
  console.log(`${color}${colors.bright}[${label}]${colors.reset} ${message}`);
}

function section(title) {
  console.log(`\n${colors.bright}${colors.cyan}${"=".repeat(80)}`);
  console.log(`${title}`);
  console.log(`${"=".repeat(80)}${colors.reset}\n`);
}

async function testPDFDocument(pdfPath) {
  try {
    section(`Testiranje: ${path.basename(pdfPath)}`);

    // 1. Učitaj PDF buffer
    log(colors.blue, "KORAK 1", "Učitavanje PDF fajla...");
    const pdfBuffer = fs.readFileSync(pdfPath);
    log(
      colors.green,
      "✓",
      `PDF učitan: ${(pdfBuffer.length / 1024).toFixed(2)} KB`
    );

    // 2. Ekstraktuj tekst
    log(colors.blue, "KORAK 2", "Ekstrakcija teksta iz PDF-a...");
    const { text, pageCount, metadata } =
      await OCRExtractionService.extractTextFromPDF(pdfBuffer);
    log(
      colors.green,
      "✓",
      `Tekst ekstraktovan: ${text.length} karaktera, ${pageCount} stranica`
    );

    console.log(
      `\n${colors.yellow}--- EKSTRAKTOVANI TEKST (prvih 500 chars) ---${colors.reset}`
    );
    console.log(text.substring(0, 500).replace(/\n/g, "↵\n"));
    console.log(
      `${colors.yellow}... (ukupno ${text.length} karaktera) ...${colors.reset}\n`
    );

    // 3. Ekstraktuj PIB-ove
    log(colors.blue, "KORAK 3", "Ekstrakcija PIB-ova...");
    const pibs = OCRExtractionService.extractPIBs(text);
    log(colors.green, "✓", `Pronađeno ${pibs.length} PIB-ova`);

    if (pibs.length > 0) {
      console.log(`\n${colors.magenta}PIB-ovi:${colors.reset}`);
      pibs.forEach((pibData, index) => {
        console.log(
          `  ${index + 1}. PIB: ${colors.bright}${pibData.pib}${colors.reset}`
        );
        console.log(
          `     Pozicija: ${colors.cyan}${pibData.position}${colors.reset}${
            pibData.inferredPosition ? " (inferred)" : " (explicit)"
          }`
        );
        console.log(`     Smjer: ${pibData.direction}`);
        console.log(
          `     Context: "${pibData.context
            .substring(0, 100)
            .replace(/\n/g, " ")}..."`
        );
        console.log("");
      });
    } else {
      console.log(`  ${colors.yellow}Nema pronađenih PIB-ova${colors.reset}\n`);
    }

    // 4. Ekstraktuj brojeve računa
    log(colors.blue, "KORAK 4", "Ekstrakcija brojeva računa...");
    const accounts = OCRExtractionService.extractAccountNumbers(text);
    log(colors.green, "✓", `Pronađeno ${accounts.length} računa`);

    if (accounts.length > 0) {
      console.log(`\n${colors.magenta}Brojevi računa:${colors.reset}`);
      accounts.forEach((accData, index) => {
        console.log(
          `  ${index + 1}. ${colors.bright}${accData.account}${colors.reset} (${
            accData.format
          })`
        );
      });
      console.log("");
    } else {
      console.log(`  ${colors.yellow}Nema pronađenih računa${colors.reset}\n`);
    }

    // 5. Provjeri QR kod
    log(colors.blue, "KORAK 5", "Provjera QR koda...");
    const hasQR = OCRExtractionService.hasQRCode(text);
    if (hasQR) {
      log(
        colors.green,
        "✓",
        "QR kod PRONAĐEN - ovo je vjerovatno FAKTURA (+40% confidence)"
      );
    } else {
      log(colors.yellow, "○", "QR kod NIJE pronađen");
    }

    // 6. Pronađi ključne riječi za tipove dokumenata
    log(colors.blue, "KORAK 6", "Analiza ključnih riječi...");
    const documentPatterns = require("./src/services/ocr/config/documentPatterns");

    const invoiceKeywords = OCRExtractionService.findKeywords(text, [
      documentPatterns.INVOICE_KEYWORDS.PRIMARY,
      documentPatterns.INVOICE_KEYWORDS.SECONDARY,
    ]);

    const statementKeywords = OCRExtractionService.findKeywords(text, [
      documentPatterns.BANK_STATEMENT_KEYWORDS.PRIMARY,
      documentPatterns.BANK_STATEMENT_KEYWORDS.SECONDARY,
    ]);

    const contractKeywords = OCRExtractionService.findKeywords(text, [
      documentPatterns.CONTRACT_KEYWORDS.PRIMARY,
      documentPatterns.CONTRACT_KEYWORDS.SECONDARY,
    ]);

    console.log(
      `\n${colors.magenta}Ključne riječi po tipu dokumenta:${colors.reset}`
    );
    console.log(
      `  FAKTURA: ${colors.bright}${Object.keys(invoiceKeywords).length}${
        colors.reset
      } match-eva`
    );
    console.log(
      `  IZVOD: ${colors.bright}${Object.keys(statementKeywords).length}${
        colors.reset
      } match-eva`
    );
    console.log(
      `  UGOVOR: ${colors.bright}${Object.keys(contractKeywords).length}${
        colors.reset
      } match-eva\n`
    );

    // 7. Analiza gornjeg dijela dokumenta (prvi 30%)
    log(colors.blue, "KORAK 7", "Analiza header-a dokumenta (prvih 30%)...");
    const headerSection = OCRExtractionService.analyzeDocumentSection(
      text,
      0.3
    );
    log(
      colors.green,
      "✓",
      `Header ekstraktovan: ${headerSection.length} karaktera`
    );

    console.log(
      `\n${colors.yellow}--- HEADER SEKCIJA (prvi 30% dokumenta) ---${colors.reset}`
    );
    console.log(headerSection.substring(0, 300).replace(/\n/g, "↵\n"));
    console.log(
      `${colors.yellow}... (ukupno ${headerSection.length} karaktera) ...${colors.reset}\n`
    );

    section("ZAKLJUČAK");

    let predictedType = "NEPOZNATO";
    let reasoning = [];

    if (hasQR && invoiceKeywords && Object.keys(invoiceKeywords).length > 0) {
      predictedType = "FAKTURA";
      reasoning.push("- QR kod prisutan (+40% confidence)");
      reasoning.push(
        `- ${Object.keys(invoiceKeywords).length} invoice keyword-a pronađeno`
      );
      reasoning.push(`- ${pibs.length} PIB-ova pronađeno`);
    } else if (statementKeywords && Object.keys(statementKeywords).length > 2) {
      predictedType = "IZVOD";
      reasoning.push(
        `- ${
          Object.keys(statementKeywords).length
        } bank statement keyword-a pronađeno`
      );
      reasoning.push(`- ${accounts.length} računa pronađeno`);
    } else if (contractKeywords && Object.keys(contractKeywords).length > 0) {
      predictedType = "UGOVOR";
      reasoning.push(
        `- ${Object.keys(contractKeywords).length} contract keyword-a pronađeno`
      );
    }

    console.log(
      `${colors.bright}Predikcija tipa: ${colors.green}${predictedType}${colors.reset}\n`
    );
    console.log("Razlog:");
    reasoning.forEach((r) => console.log(`  ${r}`));

    section("TEST ZAVRŠEN");

    return {
      success: true,
      fileName: path.basename(pdfPath),
      textLength: text.length,
      pageCount,
      pibs: pibs.length,
      accounts: accounts.length,
      hasQR,
      predictedType,
    };
  } catch (error) {
    log(colors.red, "✗ GREŠKA", error.message);
    console.error(error.stack);
    return {
      success: false,
      fileName: path.basename(pdfPath),
      error: error.message,
    };
  }
}

// Main execution
async function main() {
  const testPDFPath = path.join(
    __dirname,
    "..",
    "Documents (testing)",
    "AGROMONTInvoice01-1434314.Oct2025.pdf"
  );

  console.log(`${colors.bright}${colors.blue}`);
  console.log(
    "╔═══════════════════════════════════════════════════════════════════════════════╗"
  );
  console.log(
    "║                    OCR EXTRACTION SERVICE - INTEGRATION TEST                  ║"
  );
  console.log(
    "║                              KORAK 2 - Real PDF Test                          ║"
  );
  console.log(
    "╚═══════════════════════════════════════════════════════════════════════════════╝"
  );
  console.log(colors.reset);

  // check if test PDF exists
  if (!fs.existsSync(testPDFPath)) {
    log(colors.red, "✗", `PDF fajl ne postoji: ${testPDFPath}`);
    process.exit(1);
  }

  const result = await testPDFDocument(testPDFPath);

  console.log(
    `\n${colors.bright}Test rezultat:${colors.reset}`,
    result.success
      ? `${colors.green}SUCCESS${colors.reset}`
      : `${colors.red}FAILED${colors.reset}`
  );

  process.exit(result.success ? 0 : 1);
}

main();
