# Keyward

Keyward is a static, client-side Solana post-quantum readiness and education tool. It reads public on-chain information and presents planning context; it is **not a security audit**, does not move funds, and does not make an account quantum-safe. Nothing here implies that a quantum attack exists today.

## Run and test

Requires Node.js 22.

```text
npm ci
npm run build
npm run serve
```

Open `http://127.0.0.1:4173`. To validate changes:

```text
npm test
npx playwright install chromium
npm run test:e2e
npm audit --omit=dev
```

The browser suite starts an isolated local static server, mocks all RPC responses, checks downloads and keyboard interaction, runs axe-core, and watches for browser console and CSP errors. Lighthouse 13.7.0 against the local production build measured accessibility 100 and best practices 100; real-host/device scores can differ.

## What is verified

- The scanner accepts public Solana addresses, rejects seed-phrase-shaped pastes before RPC submission, and reads addresses only through the configured RPC endpoint.
- Wallet priority is based on SOL balance only. Programs and token mints report configured authority fields; authority addresses are checked with `getAccountInfo` to see whether their account owner is a program.
- ML-DSA-44 signing and verification use the pinned `@noble/post-quantum` 0.7.1 package. The browser bundle is generated locally and committed under `vendor/` with the package and bundled dependency licenses. Its SHA-256 is `0c7a9547e9904ced418376402fd3fee96488d9b3c6fe392892dce953ecafbac5`. The test suite checks a known-answer key-generation vector and a sign/verify round trip.
- NIST lists FIPS 203, FIPS 204, and FIPS 205 as final publications dated August 13, 2024. The table marks other statuses “verify at csrc.nist.gov”.

## Limitations

- Account-owner metadata does not identify multisig wallets that are ordinary system accounts. Keyward does not assess exchange custody, operational controls, program logic, account recoverability, or complete token value.
- SOL balance alone determines wallet ranking. Token pricing and token-based valuation are not implemented.
- NIST publication status, Solana roadmap information, and security guidance can change; confirm current details with the official source before acting.
- The ML-DSA-44 and Lamport sections are educational, not for funds. The Lamport section is conceptual only; Keyward does not implement its signature scheme. The ML-DSA library is pinned and tested here, but this project does not claim an independent audit of that library or that this demo is suitable for production.
- Browser tests and axe-core passed locally; Lighthouse scores and independent device testing have not been established.

## Privacy and RPC

The static page has no analytics, cookies, or browser storage. Scanner addresses go to the RPC URL configured in the page (default: `https://solana-rpc.publicnode.com`); the RPC operator may process them under its own policy and may rate-limit requests. If the optional proxy is used, it forwards requests to its configured upstream. See [PRIVACY.md](./PRIVACY.md).

## Production static site

`npm run build` bundles the pinned ML-DSA library into `vendor/` and produces `dist/`. The build removes `http://localhost:8787` from the production HTML CSP; `_headers` also has no localhost origin. The source `index.html` intentionally permits the local development proxy.

The GitHub Pages workflow builds `dist/`, runs unit and browser tests, then deploys from `main`. GitHub Pages does not apply the `_headers` file; the production HTML CSP meta policy remains active. The Vercel project is configured by `vercel.json` to build `dist/` as a static site; this override is important because the root `Dockerfile` is for the optional RPC proxy, not the web frontend.

## Optional RPC proxy

The proxy allows only `getBalance`, `getAccountInfo`, `getTokenAccountsByOwner`, and `getSignaturesForAddress`. It has a request timeout, 4 KB request limit, per-IP rate limit, short in-memory response cache, `/healthz`, and structured logs that omit addresses. For production, terminate TLS in a trusted reverse proxy and set `UPSTREAM_RPC` and `ALLOW_ORIGIN` as secrets/configuration, not in the static page.

Build and run the container with a read-only root filesystem:

```text
docker build -t keyward-proxy .
docker run --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m -p 8787:8787 `
  -e UPSTREAM_RPC=https://your-provider.example/key `
  -e ALLOW_ORIGIN=https://your-pages-domain.example keyward-proxy
```

Use the real provider URL through secret management; do not commit it. The process runs as the non-root `node` user. Replace the placeholder contact in `.well-known/security.txt` before public deployment.

## Security and contribution

See [SECURITY.md](./SECURITY.md) for private vulnerability reporting and [CONTRIBUTING.md](./CONTRIBUTING.md) for development rules. Keyward is licensed under MIT; the separately vendored dependencies retain their own license files.
