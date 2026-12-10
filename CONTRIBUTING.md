# Contributing to @nirholas/crypto-market-data

Thanks for helping. This is a small library: one source file, `src/index.ts`, and one test file, `tests/client.test.ts`. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Read the [LICENSE](LICENSE) first: the code is proprietary, so contributions are accepted at the maintainer's discretion.

## Setup

You need Node.js 18 or newer.

```bash
git clone https://github.com/nirholas/crypto-market-data-ts.git
cd crypto-market-data-ts
npm ci
```

## Commands

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint src
npm test            # vitest run, no network needed
npm run build       # tsup, writes dist/
npm run dev         # tsup --watch
```

Run typecheck, lint and test before you open a pull request.

## Making changes

- Branch from `main`, for example `fix/cache-ttl` or `docs/readme`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): what changed and why`, for example `fix(cache): refetch entries once their TTL has passed`.
- Fix bugs test first. Add a failing test to `tests/client.test.ts`, confirm it fails for the reason in the bug report, then fix the code.
- Keep the package free of runtime dependencies and Node.js built-ins so it keeps working in edge runtimes.
- Client methods return cached data, an empty value or `null` on failure instead of throwing. If you change what a method returns on failure, update the "When a request fails" table in `README.md`.
- Add an entry under `[Unreleased]` in `CHANGELOG.md` for any change a user would notice. Do not bump the version.

## Writing tests

Tests pass a stub `customFetch` to `MarketDataClient`, so they never reach CoinGecko, DeFiLlama or alternative.me, and use vitest fake timers for cache and rate limit behavior:

```typescript
import { expect, it } from 'vitest';
import { MarketDataClient } from '../src/index';

it('unwraps the trending response into a flat coin list', async () => {
  const customFetch = (async () =>
    new Response(JSON.stringify({ coins: [{ item: { id: 'a' } }] }))) as typeof fetch;

  const trending = await new MarketDataClient({ customFetch }).getTrending();

  expect(trending.map((c) => c.id)).toEqual(['a']);
});
```

## Pull requests

Describe what changed and why, list the commands you ran, and link the issue if there is one. The pull request template has a checklist.

## Questions

Open an [issue](https://github.com/nirholas/crypto-market-data-ts/issues).
