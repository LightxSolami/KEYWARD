# Contributing

## Local setup

- Use Node.js 22.
- Install the pinned dependency tree with `npm ci`.
- Build the vendored ML-DSA bundle and production static site with `npm run build`.
- Run unit tests with `npm test` and browser tests with `npm run test:e2e`.

The Playwright suite uses a local static server and mocks Solana RPC with `page.route`; tests must not make live RPC requests.

## Change expectations

- Keep all UI styling monochrome.
- Preserve the strict CSP, avoid inline scripts/styles and external runtime CDNs, and render untrusted text with `textContent`.
- Never add storage, analytics, or secret-key collection.
- Do not implement cryptographic primitives. Cryptographic operations must use a pinned, licensed dependency; keep its local vendor bundle, license, checksum, and known-answer tests in sync.
- Keep claims about NIST status linked to csrc.nist.gov or mark them “verify at csrc.nist.gov”.
- Include focused tests for behavior changes and explain remaining limitations.

## Pull requests

Describe the user-visible change, security/privacy impact, and test evidence. Do not include real addresses linked to people, API credentials, private keys, or seed phrases.
