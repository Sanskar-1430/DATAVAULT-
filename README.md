# DataVault

DataVault finds and redacts personally identifiable information in text and CSV files in your browser. Try the synthetic support ticket, review the highlighted matches, choose a redaction mode, and download the sanitized document.

## Run locally

Requires Node.js 22.13 or later and npm.

~~~sh
npm ci
npm run dev
~~~

For a production preview with the deployment security headers, run **npm run build** followed by **npm start** and open **http://127.0.0.1:8080**.

## Use the workspace

1. Choose **Load sample**, paste into the **Edit** tab, or choose **Upload file** and select a UTF-8 TXT or CSV file. You can also drop one file into the workspace. The input limit is 1 MiB.
2. Compare **Original input** and **Sanitized output**. Use **Highlights** to review original matches. For pasted CSV, set **Format** to **CSV**.
3. Choose **Full mask** for fixed redactions, **Partial mask** for limited context, or **Pseudonymize** for consistent aliases within the current document. **Detection settings** controls which categories are scanned.
4. Review the result and download it as TXT or CSV. CSV export preserves rows and fields and escapes formula-like values. **Clear** removes the document from this session.

The detector covers emails, Indian and international phone numbers, IPv4 and IPv6, PAN, Aadhaar, and payment card candidates. Checks include numbering-plan data, PAN structure, Verhoeff, and Luhn. These checks assess syntax or checksums. Review sanitized output because pattern-based detection can miss unusual formats or retain identifying context in partial mode. CSV expects comma-delimited UTF-8 with consistent record line endings.

## Privacy and architecture

- React renders document contents as text. The browser reads files directly and passes them to a dedicated worker for detection, validation, redaction, and CSV parsing. The worker terminates after each scan, and a newer edit cancels an unfinished scan.
- The current document, results, and activity remain in the tab’s memory. The activity log records only action, time, source type, mode, and match count. Pseudonym mappings live inside one worker job.
- The static server has no document endpoint. The production CSP blocks outbound connections, and the app bundles its scripts and styles locally. Export uses a browser Blob URL that is revoked after use.

## Verify

~~~sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
~~~

On Windows with Chrome already installed, set **$env:DATAVAULT_CHROMIUM_CHANNEL = 'chrome'** before the browser test command. Use **DATAVAULT_TEST_PORT** if port 4180 is occupied.

## Deploy and submit

The [Google Cloud deployment guide](DEPLOYMENT.md) covers Cloud Run, Cloud Build, Artifact Registry, and Cloud Monitoring. See the [evaluation matrix](EVALUATION_MATRIX.md), [prompt log](PROMPT_LOG.md), and [project status](PROJECT_STATUS.md) for verification and submission readiness.
