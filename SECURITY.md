# Security Policy

## Reporting a vulnerability

Please do not publish vulnerability details or sensitive data in a public issue. If GitHub's private vulnerability reporting is enabled for this repository, use it to contact the maintainers. Otherwise, contact the repository maintainer through their GitHub profile before disclosing details publicly. Include the affected component, steps to reproduce, and potential impact. Do not include real personal or document data in a report.

There is no published response-time commitment. Reports will be reviewed on a best-effort basis.

## Supported code

Security fixes are intended for the latest code on the repository's `main` branch. Older commits and forks may not receive fixes.

## Data handling

DataVault is designed to process selected document contents in the browser. The current implementation reads files in the browser and performs scanning in a browser worker; it has no document upload endpoint. The app's theme preference is the only application preference written to local storage. The deployed Vercel configuration and the bundled static server both define a Content Security Policy that sets `connect-src 'none'`.

These statements describe the inspected source and configuration. They are not a guarantee against browser extensions, compromised dependencies or hosting infrastructure, and they do not replace runtime verification of a particular deployment.

## Safe testing

Use synthetic documents and accounts you control. Avoid denial-of-service testing, accessing another person's data, or changing/deleting production data. Stop testing if you encounter real user data.
