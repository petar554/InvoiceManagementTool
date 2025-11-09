/**
 * Test Script: Google Vision + AI Fallback OCR
 *
 * Testira novu OCR arhitekturu izolovano od ostatka sistema
 *
 * Usage:
 * 1. Postavi .env varijable (GOOGLE_APPLICATION_CREDENTIALS, OPENAI_API_KEY)
 * 2. node test-google-vision-ocr.js
 */

require("dotenv").config({ override: true });
const fs = require("fs");
const path = require("path");
const OCRExtractionService = require("./src/services/ocr/OCRExtractionService");

// Initialize OCR service AFTER .env loads
const ocrService = new OCRExtractionService();

// Terminal colors
const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
};

function log(color, label, message) {
  console.log(`${color}${colors.bright}[${label}]${colors.reset} ${message}`);
}

function section(title) {
  console.log(`\n${colors.bright}${colors.cyan}${"=".repeat(80)}`);
  console.log(`${title}`);
  console.log(`${"=".repeat(80)}${colors.reset}\n`);
}

async function testPDF(pdfPath) {
  try {
    section(`📄 Testing: ${path.basename(pdfPath)}`);

    // 1. Load PDF
    log(colors.blue, "STEP 1", "Loading PDF file...");
    const buffer = fs.readFileSync(pdfPath);
    log(
      colors.green,
      "✓",
      `PDF loaded: ${(buffer.length / 1024).toFixed(2)} KB`
    );

    // 2. Extract text with Google Vision + AI fallback
    log(colors.blue, "STEP 2", "Extracting text with OCR...");
    const startTime = Date.now();

    const result = await ocrService.extractTextFromPDF(buffer);

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    log(colors.green, "✓", `OCR completed in ${duration}s`);

    // 3. Display results
    section("📊 RESULTS");

    // Format method name for display
    const methodDisplay = {
      "google-vision": "Google Vision API",
      "gpt4-mini-vision": "AI Fallback (GPT-4o mini)",
      error: "❌ Error",
      "N/A": "❓ Unknown",
    };

    const method = result.metadata?.ocrMethod || "N/A";
    const methodLabel = methodDisplay[method] || method;

    console.log(`${colors.bright}Method:${colors.reset} ${methodLabel}`);
    console.log(
      `${colors.bright}Confidence:${colors.reset} ${(
        (result.metadata?.ocrConfidence || 0) * 100
      ).toFixed(1)}%`
    );
    console.log(
      `${colors.bright}Needs Review:${colors.reset} ${
        result.metadata?.needsReview
          ? colors.red + "YES" + colors.reset
          : colors.green + "NO" + colors.reset
      }`
    );

    // Display review reason if document needs manual review
    if (result.metadata?.needsReview && result.metadata?.reviewReason) {
      console.log(
        `${colors.bright}Review Reason:${colors.reset} ${colors.yellow}${result.metadata.reviewReason}${colors.reset}`
      );
    }

    console.log(
      `${colors.bright}Text Length:${colors.reset} ${result.text.length} characters`
    );

    // 4. Extract PIBs
    log(colors.blue, "STEP 3", "Extracting PIBs...");

    // Use PIBs from AI Fallback if available, otherwise extract from text
    // AI Fallback provides pre-classified PIBs (ISSUER/RECEIVER)
    const pibsFromAI = result.metadata?.pibs && result.metadata.pibs.length > 0;
    const pibs = pibsFromAI
      ? result.metadata.pibs
      : ocrService.extractPIBs(result.text);

    if (pibs.length > 0) {
      const source = pibsFromAI ? " (from AI)" : " (from OCR)";
      console.log(
        `\n${colors.magenta}PIBs Found (${pibs.length})${source}:${colors.reset}`
      );
      pibs.forEach((pibData, idx) => {
        const positionColor =
          pibData.position === "ISSUER"
            ? colors.cyan
            : pibData.position === "RECEIVER"
            ? colors.green
            : colors.yellow;
        console.log(
          `  ${idx + 1}. ${colors.bright}${pibData.pib}${
            colors.reset
          } - ${positionColor}${pibData.position}${colors.reset}`
        );
        console.log(
          `     Direction: ${pibData.direction}, Inferred: ${
            pibData.inferredPosition ? "Yes" : "No"
          }`
        );
      });
    } else {
      console.log(`\n${colors.yellow}⚠️  No PIBs found${colors.reset}`);
    }

    // 5. Extract account numbers
    log(colors.blue, "STEP 4", "Extracting account numbers...");
    const accounts = ocrService.extractAccountNumbers(result.text);

    if (accounts.length > 0) {
      console.log(
        `\n${colors.magenta}Account Numbers Found (${accounts.length}):${colors.reset}`
      );
      accounts.forEach((acc, idx) => {
        console.log(
          `  ${idx + 1}. ${colors.bright}${acc.account}${colors.reset} (${
            acc.format
          })`
        );
      });
    } else {
      console.log(
        `\n${colors.yellow}⚠️  No account numbers found${colors.reset}`
      );
    }

    // 6. Display extracted text preview
    section("📝 EXTRACTED TEXT PREVIEW");
    const preview = result.text.substring(0, 500).replace(/\n/g, "↵\n");
    console.log(preview);
    if (result.text.length > 500) {
      console.log(
        `${colors.yellow}... (${result.text.length - 500} more characters)${
          colors.reset
        }`
      );
    }

    // 7. Final verdict
    section("✅ TEST SUMMARY");

    const expectedPIBs = 1 || 2;
    const success =
      pibs.length >= expectedPIBs && result.metadata?.ocrConfidence >= 0.7;

    if (success) {
      log(colors.green, "✓ SUCCESS", "Document processed successfully");
    } else if (result.metadata?.needsReview) {
      const reason = result.metadata?.reviewReason || "Unknown reason";
      log(
        colors.yellow,
        "⚠ MANUAL REVIEW",
        `Document flagged for manual review (${reason})`
      );
    } else {
      log(colors.red, "✗ FAILED", "OCR failed to extract required data");
    }

    console.log(`\n${colors.bright}Summary:${colors.reset}`);
    console.log(`  - PIBs found: ${pibs.length}/${expectedPIBs}`);
    console.log(
      `  - Confidence: ${((result.metadata?.ocrConfidence || 0) * 100).toFixed(
        1
      )}%`
    );
    console.log(`  - Method: ${methodLabel}`);
    console.log(`  - Duration: ${duration}s`);

    // Display review reason in summary if needed
    if (result.metadata?.needsReview && result.metadata?.reviewReason) {
      console.log(`  - Review Reason: ${result.metadata.reviewReason}`);
    }

    return {
      success,
      pibs: pibs.length,
      confidence: result.metadata?.ocrConfidence || 0,
      method: result.metadata?.ocrMethod,
      needsReview: result.metadata?.needsReview,
    };
  } catch (error) {
    log(colors.red, "✗ ERROR", error.message);
    console.error(error.stack);
    return {
      success: false,
      error: error.message,
    };
  }
}

async function main() {
  console.log(`${colors.bright}${colors.blue}`);
  console.log(
    "╔═══════════════════════════════════════════════════════════════════════════════╗"
  );
  console.log(
    "║          GOOGLE VISION + AI FALLBACK OCR - INTEGRATION TEST                  ║"
  );
  console.log(
    "║                        Nov 2025 - New Architecture                            ║"
  );
  console.log(
    "╚═══════════════════════════════════════════════════════════════════════════════╝"
  );
  console.log(colors.reset);

  // Check environment variables
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    log(colors.red, "✗", "GOOGLE_APPLICATION_CREDENTIALS not set in .env");
    log(
      colors.yellow,
      "ℹ",
      "Get credentials from: https://console.cloud.google.com/apis/credentials"
    );
    process.exit(1);
  }

  if (!process.env.OPENAI_API_KEY) {
    log(
      colors.yellow,
      "⚠",
      "OPENAI_API_KEY not set - AI fallback will be disabled"
    );
  }

  // Test PDF path
  const testPDFPath = path.join(
    __dirname,
    "..",
    "Documents (testing)",
    "35IZMIRBUDVAInvoice345-202529.09.2025.pdf"
  );

  if (!fs.existsSync(testPDFPath)) {
    log(colors.red, "✗", `Test PDF not found: ${testPDFPath}`);
    process.exit(1);
  }

  // Run test
  const result = await testPDF(testPDFPath);

  // Exit with appropriate code
  process.exit(result.success ? 0 : 1);
}

// Run test
main().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
