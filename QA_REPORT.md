# DataVault QA, privacy and security audit

Audited on 2026-11-27 against the current repository and a local production build served by Node on loopback. Browser checks used fresh Chromium contexts and synthetic documents. Spreadsheet testing used an isolated local Excel instance and a harmless synthetic CSV.

**PASS** = executed and verified. **FAIL** = executed and failed. **NOT TESTED** = not executed. **INCONCLUSIVE** = evidence insufficient for the stated scope.

## Automated results

| Command or check | Status | Result |
|---|---|---|
| Initial unit suite | PASS | 47 of 47 existing tests passed. |
| Embedded IPv4 strict-format regression before repair | FAIL | The original detector returned the full IPv6 candidate without flagging the padded IPv4 octet as invalid. |
| Focused Chromium baseline with new regressions | FAIL | 3 passed, 1 failed. Copy remained enabled when all six detectors were switched off. |
| Final npm run test | PASS | 47 of 47 tests across two files. |
| Final npm run build | PASS | TypeScript and Vite production build completed. |
| Final npm run test:e2e | PASS | 20 of 20 cases across dark and light Chromium projects. |
| npm audit | PASS | The npm registry returned zero known advisories for the audited dependency tree. |
| Excel 16.0 synthetic CSV check | PASS | The tested cell imported as text and remained a non-formula after one CSV save and reopen. |

## Detection and workspace

| Feature | Status | Evidence |
|---|---|---|
| Email | PASS | Valid synthetic addresses match and redact. Malformed email-like text is filtered. |
| Indian and international phone numbers | PASS | Indian, US and UK fixtures match. A structurally recognizable Indian candidate can fail the numbering plan and still redact. |
| IPv4 and IPv6 | PASS | Valid standalone, compressed, expanded, scoped and mapped fixtures were covered. Invalid standalone syntax was filtered. A parser-accepted IPv6 value with a padded embedded IPv4 octet is now marked invalid and masked. |
| PAN candidate and structural check | PASS | Valid structure passes. A disallowed holder code and zero serial are reported as invalid candidates. |
| Aadhaar candidate and Verhoeff | PASS | Independent format and checksum outcomes include a valid format with a bad checksum and an invalid format with a good checksum. |
| Payment card candidate and Luhn | PASS | A known positive test vector matches. The altered check digit and the all-zero candidate are filtered. |
| Full Mask and Partial Mask | PASS | Exact replacement text and partial retained digits were checked. |
| Pseudonymization | PASS | Repeated values and equivalent spellings reuse aliases within a document, aliases are category-scoped, and a new analysis starts fresh. |
| Overlap resolution and offsets | PASS | Tests cover nested matches, disjoint survivors, UTF-16 offsets, Unicode separators, replacements of different lengths, and quoted CSV field offsets. |
| Clear and reset | PASS | Confirmation, cancellation, Escape, cleared source, reset actions, and empty-state export blocking were exercised. |
| Copy, download and keyboard actions | PASS | Chromium checked clipboard contents, filename and exported bytes, the copy shortcut, file picker, process shortcut, and clear shortcut. |
| Filtered results and release guard | PASS | Category toggles update results. Disabling every detector hides the output and blocks copy and download. Enabling a detector restores export after a fresh scan. |

Identity, issuance, ownership and reachability were **NOT TESTED**. The PII checks are local format, checksum, or numbering-plan checks.

## TXT, CSV and input handling

| Check | Status | Evidence |
|---|---|---|
| TXT upload and export | PASS | File chooser and keyboard picker read synthetic TXT. Downloaded TXT name and bytes were verified. |
| CSV upload and export | PASS | Drag-and-drop and the file input were exercised. Browser test checked exact exported bytes including a comma, escaped quotes and CRLF inside a quoted field. |
| CSV structure and offsets | PASS | Unit tests checked BOM, CRLF, final newline, rows and columns, a trailing empty field, doubled quotes, embedded newlines, and highlights across escaping. |
| Malformed CSV | PASS | Invalid quoting produces an error, blocks stale export, and clears correctly on reset. |
| File validation and size limit | PASS | Unit tests rejected unsupported extensions, binary controls, malformed UTF-8 and oversized input, including multi-byte pasted text. Browser tests verified an oversized TXT error and disabled export. |
| Formula protection on export | PASS | Parsed cells checked ASCII formula prefixes, full-width variants, leading whitespace and controls. The exported CSV matched the escaped fixture. Excel 16.0 opened that fixture as text and preserved that outcome after one save and reopen. |
| Spreadsheet-wide compatibility | INCONCLUSIVE | Different Excel builds, locales, import settings and other spreadsheet applications may reinterpret CSV escaping. The audit verified one Excel environment and a harmless fixture. [OWASP CSV injection guidance](https://owasp.org/www-community/attacks/CSV_Injection) |

## Security findings and repairs

| Finding | Impact | Initial status | Final status |
|---|---|---|---|
| Copy and download could release unscanned text when every detector was disabled | A user could treat raw content as sanitized output. | FAIL | PASS. A shared release guard covers the controls and handlers. The output pane also hides the raw result. |
| Embedded IPv4 syntax used the IPv6 parser's permissive dotted-tail handling | A zero-padded octet escaped the stricter format check applied to standalone IPv4. | FAIL | PASS. The detector now checks the dotted tail with the strict four-part decimal validator. It reports the whole candidate as invalid and still masks it. [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986.html#section-3.2.2) |
| Scan errors and the status display could disagree | The inspector could stay on an ellipsis and the footer could imply that no document was loaded. | NOT TESTED before repair. Identified in source. | PASS. The regression checks a visible scan error, blocked export and recovery through reset. |

## Privacy and potential data exit paths

The source review and Chromium observations cover different evidence. The runtime results below apply to the exercised flows on the local production build.

| Surface | Code-level review | Runtime result |
|---|---|---|
| File reading and worker messages | The browser reads the File into tab memory. The app sends text through Worker postMessage to a same-origin local worker. There is no document upload route. | PASS. The TXT and CSV flows processed synthetic files locally. |
| Fetch, XHR, sockets, beacons and analytics | Application source contains no document-bearing network or analytics call site. The compiled bundle includes Vite's static module-preload fetch and Papa Parse's optional XHR downloader. DataVault passes Papa Parse in-memory text without enabling download. No application WebSocket, EventSource or beacon call was found. Vite dev tooling has a separate HMR channel. | PASS. The browser network test observed only same-origin static GETs without bodies or query strings. It checked URLs and headers for the synthetic marker, address and alias, and observed no WebSockets in the tested flow. |
| Persistent browser data | The only application storage write is datavault.theme. Document contents and aliases live in memory. There is no application cookie, service worker, IndexedDB or cache write path. | PASS. After processing and download, Chromium found only the expected theme key and empty cookies, sessionStorage, IndexedDB, Cache Storage and service-worker registrations. Reload returned to the bundled sample. |
| Logs and errors | Activity rows carry action, origin category, timestamp, mode and match count. The worker returns controlled error messages. The server logs startup without request or document bodies. | PASS. The tested browser console and activity pane contained neither the synthetic document marker, synthetic address nor pseudonym. |
| DOM rendering | Document data is rendered as React text nodes and a textarea value. There is no raw HTML insertion or document-controlled URL sink in the inspected components. | PASS. A markup-shaped fixture remained text. No corresponding image element or request appeared. |
| Production HTTP delivery | The static server allows GET/HEAD and serves a fixed set of assets plus health. CSP includes connect-src 'none', form-action 'none' and same-origin asset directives. Framing, sniffing and referrer sharing are restricted by response headers. | PASS. Chromium checked production CSP, health, write rejection and a missing route. Hosted headers remain NOT TESTED. |
| Clipboard and downloads | These are deliberate data exits. Copy writes the current sanitized result. Download creates a revoked Blob URL and a fixed filename. Unrecognized values and categories deliberately excluded from a scan can remain in the result. | PASS for the tested outputs. Clipboard history, cross-device sync, downloaded files, and downstream sharing are controlled by the user's environment. |
| Delivered code and integrations | React, Papa Parse, ipaddr.js, libphonenumber-js and UI dependencies are bundled. No runtime CDN is configured. GitHub Actions and Google Cloud build and deployment actions are infrastructure operations. The monitoring script targets /healthz. Build tags and dependencies are supply-chain trust boundaries. | PASS for the published npm advisory lookup and exercised same-origin asset loading. Hosted Cloud Run, proxy logging, monitoring and independent supply-chain review are NOT TESTED. |
| External browser and host controls | Extensions, endpoint software, OS capture, dev build tooling, and modified hosting assets sit outside the application-level checks. | NOT TESTED. |

## Accessibility and reliability

| Check | Status | Evidence |
|---|---|---|
| Keyboard navigation and accessible labels | PASS | Role-based interactions, skip link focus and activation, keyboard actions, and dialog cancellation passed. |
| Focus indicator | PASS | Chromium verified a solid focus outline on the keyboard-focused skip link. |
| Dark, light and system themes | PASS | Explicit overrides persisted, and System followed the emulated OS preference. |
| Reduced motion | PASS | Preference control worked and the tested action had zero transition duration under the OS setting. |
| Responsive layout | PASS | Chromium ran desktop and 390-pixel mobile flows. The mobile test found no horizontal page overflow. |
| Automated accessibility | PASS | Axe reported no violations for the tested tags, views and theme combinations. Full assistive technology and WCAG conformance review are NOT TESTED. |
| Loading, empty and error states | PASS | Scanning disables export until the fresh result is ready. Oversized upload, invalid CSV, and clear/reset states passed. |

## Manual browser DevTools verification

Manual DevTools verification is **NOT TESTED**. The tests above collected runtime evidence through Playwright. Repeat this procedure on the exact URL and deployment used for release.

1. Open the production build in a fresh browser profile or private window and use synthetic input only. For local testing, build with npm run build and serve with npm start. Record the URL, browser version, and build.
2. Open DevTools **Network** before reloading. Select **All**, enable **Preserve log**, disable cache, then reload. Inspect the document and worker response headers for production CSP. Record the startup requests and the expected asset origin. [Chrome Network reference](https://developer.chrome.com/docs/devtools/network/reference)
3. Paste a unique synthetic marker and a test address. Upload independent TXT and CSV fixtures with another synthetic marker. Process each mode, copy, download, clear, and reload. Use distinctive fake filenames. Check the request list for unexpected domains, WebSocket frames, and requests in **Fetch/XHR**, **Other**, and **All**.
4. Inspect request URLs, query parameters, headers and **Payload** for each newly observed request. Mark a failure if document content, a document filename, or an alias appears in network traffic. A local Blob download is expected.
5. In **Application**, inspect Local Storage, Session Storage, IndexedDB, Cookies, Cache Storage and Service Workers for the app origin. Change the theme, process another synthetic file, then check again after reload. The theme key is the expected application preference. [Chrome Application cookies reference](https://developer.chrome.com/docs/devtools/application/cookies/)
6. Inspect the page and worker console contexts and the DataVault **Security audit** view for synthetic markers, addresses, filenames and aliases. Record findings and use only synthetic input in any saved evidence.

## Modified files and execution record

- [Workspace release and error states](src/App.tsx)
- [IP candidate validation](src/core/detect.ts)
- [Unit validation regression](src/core/validation.audit.test.ts)
- [Chromium QA and privacy regressions](e2e/workspace.spec.ts)
- [Project status](PROJECT_STATUS.md), [evaluation matrix](EVALUATION_MATRIX.md), and this report

The following commands ran in Windows PowerShell.

~~~powershell
npm.cmd run test
npm.cmd run build
$env:DATAVAULT_CHROMIUM_CHANNEL = 'chrome'
$env:DATAVAULT_TEST_PORT = '4202'
npm.cmd run test:e2e -- --project=dark --grep 'blocks release|blocks stale export|keeps the synthetic marker|CSV drop'
$env:DATAVAULT_TEST_PORT = '4203'
npm.cmd run test:e2e
npm.cmd audit --json
npm.cmd ls --depth=0
git -c core.safecrlf=false diff --check
~~~

Source inspection used rg, Get-Content and a read-only built-bundle check. The spreadsheet check used Excel.Application via PowerShell COM automation with synthetic temporary CSV files.

## Remaining coverage

- **NOT TESTED** The manual DevTools procedure, hosted deployment headers and traffic, browser extensions and OS persistence, Firefox and Safari, physical mobile devices, and full screen-reader review.
- **INCONCLUSIVE** Spreadsheet behavior across other versions, locales and importers. Excel 16.0 passed the specific round-trip fixture.
- **NOT TESTED** The separate CSO scanner. Its launcher was unavailable. The source review, npm advisory lookup and local runtime checks in this report ran independently.
