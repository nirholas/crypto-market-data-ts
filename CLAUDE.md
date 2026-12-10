# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

`@nirholas/crypto-market-data` is a zero-dependency TypeScript client for CoinGecko, DeFiLlama and alternative.me (Fear and Greed) data, with an in-memory cache and a request rate limiter. The whole library is one file, `src/index.ts`. It is published to npm as `@nirholas/crypto-market-data` and built with tsup into ESM, CommonJS and `.d.ts` files.

## Commands

```bash
npm ci              # install from the lockfile
npm run typecheck   # tsc --noEmit (strict, noUncheckedIndexedAccess)
npm run lint        # eslint src (flat config in eslint.config.js)
npm test            # vitest run, tests in tests/client.test.ts, no network needed
npm run build       # tsup, writes dist/
```

Run typecheck, lint and test before every commit. Node.js 18 or newer.

## Layout

- `src/index.ts`: types, `CACHE_TTL`, `MarketDataError`, `MarketDataClient`, formatting helpers, the default `marketData` instance and the legacy function exports.
- `tests/client.test.ts`: vitest suite. It passes a stub `customFetch`, so it never touches the network. Fake timers drive the cache tests.
- `tsup.config.ts`: build config (entry `src/index.ts`, ESM and CJS, `platform: 'neutral'`).
- `plugins/crypto-market-data-sdk/` and `.claude-plugin/marketplace.json`: Claude Code plugin that ships a skill describing this library.
- `llms.txt`, `llms-full.txt`, `.well-known/ai-plugin.json`: machine-readable descriptions. Keep them in step with `README.md`.

## Rules that matter here

- Keep the package free of runtime dependencies and of Node.js built-ins, so it keeps loading in edge runtimes. Use `fetch`, `AbortController`, `Map` and `Date` only.
- Client methods do not throw on request failure. They return cached data, an empty value or `null`. Keep that contract, and update the "When a request fails" table in `README.md` if a method changes.
- Cache TTLs live in the exported `CACHE_TTL`. An expired entry is only used when a refetch fails.
- Call the configured fetch as a plain function (`const doFetch = this.config.customFetch; doFetch(...)`). Calling it as a method of the config throws "Illegal invocation" in browsers and Workers.
- Fix bugs test first: add a failing test in `tests/client.test.ts`, then the fix.
- Do not bump the version, tag, or publish. Do not edit `LICENSE` or anything under `.github/workflows/`.
- The block in `SECURITY.md` between `<!-- pq-crypto:start -->` and `<!-- pq-crypto:end -->` and the block in `README.md` between `<!-- three.ws:growth -->` and `<!-- /three.ws:growth -->` are machine-written. Keep them byte for byte.
