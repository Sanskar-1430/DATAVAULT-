# DataVault evaluation matrix

| Criterion | Implementation | Evidence |
| --- | --- | --- |
| Code quality | Typed detectors, file handling, CSV pipeline, worker messages, and React views. | TypeScript and Vite production build pass. |
| Security | Memory-only document state, metadata-only audit, static serving, restrictive CSP, escaped rendering, and formula protection. | Chromium checked that paste, upload, and export produced only static GET requests, browser storage stayed empty, and markup rendered as text. Unit tests cover dangerous CSV cell prefixes and invalid files. |
| Efficiency | Debounced worker scanning, cancellation on edit, bounded document sizes and previews, linear replacement assembly, and no remote dependencies at runtime. | Production build emits a separate worker. Chromium tests exercise repeated mode changes and file loads. |
| Testing | Unit tests cover all categories, checksums, invalid candidates, overlap resolution, alias consistency, offsets, file decoding, and CSV structure. | **47 unit tests** and **20 Chromium test cases across dark and light themes** passed locally. [QA report](QA_REPORT.md) |
| Accessibility | Semantic regions, labeled controls, a skip link, visible focus, reduced motion, and mobile layout. | Reviewed desktop and mobile screenshots. Chromium verified keyboard focus and no horizontal overflow at 390 px. Axe reported zero automated WCAG A/AA violations on the tested mobile workspace. |
| Problem alignment | TXT and CSV input, drag-and-drop, noisy synthetic sample, highlighted input and output, three redaction modes, counts, export, and five views. | Vitest and Chromium cover the core processing flows. |
| Google Cloud | Cloud Run container, Cloud Build pipeline, Artifact Registry image publishing, and Monitoring uptime setup. | The local production server returns a healthy response. Cloud resources require project access and have no live verification yet. |
