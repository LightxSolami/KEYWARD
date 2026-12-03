# Privacy

The static Keyward page has no analytics, cookies, browser storage, or Keyward-owned application server. It processes scanner input in the page and sends only the public address data required for the selected Solana RPC request to the RPC URL configured in the page. The RPC provider receives those addresses and may process them under its own privacy policy.

The optional proxy is a separately operated component. It forwards allowlisted read-only RPC requests to the configured upstream. It keeps an in-memory response cache (15 seconds by default) and in-memory per-IP rate-limit counters (60 seconds); neither is persistent. Structured proxy logs contain method, status, duration, and error type, not addresses or request parameters. The proxy operator and upstream provider may still observe network metadata such as client IP addresses.

Seed phrases and private keys are not needed. Paste-time detection blocks recognized seed-phrase-shaped text, and scanner validation blocks it before any RPC request. Do not paste secrets into the page.

The ML-DSA-44 educational tool performs key generation, signing, and verification locally. Its ephemeral keys and signatures remain in page memory and are not saved or sent over the network.
