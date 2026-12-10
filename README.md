# @nirholas/crypto-market-data

[![npm version](https://img.shields.io/npm/v/@nirholas/crypto-market-data.svg)](https://www.npmjs.com/package/@nirholas/crypto-market-data)

@nirholas/crypto-market-data is a zero-dependency TypeScript client that fetches cryptocurrency prices, market stats, DeFi TVL and the Fear and Greed Index from the public CoinGecko, DeFiLlama and alternative.me APIs, with an in-memory cache and a request rate limiter built in. It needs no API key and runs anywhere with a global `fetch`, including Node.js 18+ and edge runtimes.

## What it does

- One `MarketDataClient` class (plus a ready-made `marketData` instance and one standalone function per method) that wraps 24 read-only methods: prices, top coins, trending, global stats, coin details, history, OHLC candles, exchanges, tickers, categories, search, comparison, developer and community stats, derivatives, DeFi protocols and chains, and the Fear and Greed Index.
- A per-client cache with a different TTL per endpoint (30 seconds for prices up to 1 hour for static lists).
- A per-client request counter that stops calling the API once you pass a limit (default 25 requests per 60 seconds, sized for the free CoinGecko tier) and backs off after an HTTP 429.
- Full type definitions, ESM and CommonJS builds, and a few formatting helpers.

## What it does not do

- It does not throw when a request fails. Every client method catches errors and returns cached data, an empty value or `null` (see [When a request fails](#when-a-request-fails)).
- It does not take an API key, so it cannot use CoinGecko's paid or demo-key endpoints. Every call goes to `api.coingecko.com`, `api.llama.fi` or `api.alternative.me`.
- It does not share a cache or rate limit across clients or processes. Each `MarketDataClient` keeps its own in memory.
- It does not stream prices. Every method is a plain request and response.

## Installation

```bash
npm install @nirholas/crypto-market-data
```

Node.js 18 or newer is required (`engines.node` is `>=18.0.0`) because the client uses the global `fetch`. The package ships ESM (`dist/index.js`) and CommonJS (`dist/index.cjs`) builds with matching `.d.ts` files.

This README describes the source on the main branch. [CHANGELOG.md](CHANGELOG.md) lists the fixes that are not in a published npm version yet.

## Quick start

```typescript
import { MarketDataClient, formatPrice, formatPercent } from '@nirholas/crypto-market-data';

const client = new MarketDataClient();

const overview = await client.getMarketOverview();
console.log(`BTC ${formatPrice(overview.btcPrice)}, ETH ${formatPrice(overview.ethPrice)}`);
console.log(`Fear and Greed: ${overview.fearGreed?.value} (${overview.fearGreed?.value_classification})`);

const coins = await client.getTopCoins(10);
for (const coin of coins) {
  console.log(`${coin.name}: ${formatPrice(coin.current_price)} (${formatPercent(coin.price_change_percentage_24h)})`);
}
```

Prefer functions over a class? Every method is also exported as a standalone function backed by a shared `marketData` instance:

```typescript
import { getTopCoins, getFearGreedIndex } from '@nirholas/crypto-market-data';

const coins = await getTopCoins(10);
const fearGreed = await getFearGreedIndex();
```

## Configuration

```typescript
import { MarketDataClient, type MarketDataConfig } from '@nirholas/crypto-market-data';

const config: MarketDataConfig = {
  rateLimitWindow: 60000,     // window length in ms
  maxRequestsPerWindow: 25,   // API calls allowed per window
  timeout: 10000,             // per-request timeout in ms
  userAgent: 'my-app/1.0',    // sent as the User-Agent header
  customFetch: fetch,         // any fetch-compatible function
};

const client = new MarketDataClient(config);
```

| Option | Default | Meaning |
|---|---|---|
| `rateLimitWindow` | `60000` | Length of the rate limit window in milliseconds. |
| `maxRequestsPerWindow` | `25` | Requests the client will send per window. Further calls are answered from cache or with an empty result until the window resets. |
| `timeout` | `10000` | Milliseconds before a request is aborted. |
| `userAgent` | `CryptoMarketData/1.0` | Value of the `User-Agent` header. |
| `customFetch` | global `fetch` | Replacement fetch, for proxies, retries, tests or polyfills. It is called as a plain function. |

Cache TTLs are the exported constant `CACHE_TTL` and are not configurable per client.

## Methods

Coin IDs are CoinGecko IDs such as `bitcoin` or `solana`, not ticker symbols. Use `searchCoins` to resolve a symbol.

### Prices and market data (CoinGecko)

| Method | Returns |
|---|---|
| `getSimplePrices()` | USD price and 24h change for bitcoin, ethereum and solana. |
| `getTopCoins(limit = 50)` | Top coins by market cap with 7 day sparkline. |
| `getTrending()` | Trending coins from CoinGecko search. |
| `getGlobalMarketData()` | Total market cap, volume and dominance. |
| `getCoinDetails(coinId)` | Full coin record without tickers or localization. |
| `getMarketOverview()` | Prices, global stats, Fear and Greed, top 10 coins and trending in one call. |
| `getGlobalDeFiData()` | CoinGecko's global DeFi market cap and dominance figures. |

### Fear and Greed Index (alternative.me)

| Method | Returns |
|---|---|
| `getFearGreedIndex()` | Latest reading: `value` (0 to 100, a number), `value_classification`, `timestamp`, `time_until_update`. |

### DeFi TVL (DeFiLlama)

| Method | Returns |
|---|---|
| `getTopProtocols(limit = 20)` | Protocols ranked by TVL. Centralized exchange reserves (category `CEX`) and zero-TVL entries are left out. |
| `getTopChains(limit = 20)` | Chains ranked by TVL. |

### History (CoinGecko)

| Method | Returns |
|---|---|
| `getHistoricalPrices(coinId, days, interval?)` | Prices, market caps and volumes. `days` is a number or `'max'`; `interval` is `'minutely'`, `'hourly'` or `'daily'`. |
| `getOHLC(coinId, days)` | Candles as `{ timestamp, open, high, low, close }`. `days` snaps to the nearest of 1, 7, 14, 30, 90, 180, 365. |
| `getHistoricalPrice(coinId, date)` | Snapshot on one day. `date` is `DD-MM-YYYY`. |

### Exchanges, categories, search (CoinGecko)

| Method | Returns |
|---|---|
| `getCoinTickers(coinId, page = 1)` | Trading pairs for a coin, by volume. |
| `getExchanges(perPage = 100, page = 1)` | Exchange list. |
| `getExchangeDetails(exchangeId)` | One exchange. |
| `getCategories()` | Coin categories. |
| `getCategoryCoins(categoryId, perPage = 100, page = 1)` | Coins in a category. |
| `searchCoins(query)` | Coins, exchanges, categories and NFTs. Queries under 2 characters return empty lists without a request. |
| `compareCoins(coinIds)` | Side-by-side figures for up to 25 coins, including 7 and 30 day change. |
| `getCoinsList()` | Every coin ID, symbol and name. |
| `getCoinDeveloperData(coinId)` | GitHub activity figures. |
| `getCoinCommunityData(coinId)` | Social follower figures. |
| `getDerivativesTickers()` | Derivatives market tickers. |

### Client control

| Method | Returns |
|---|---|
| `getCacheStats()` | `{ size, keys }` for the in-memory cache. |
| `clearCache()` | Empties the cache. |
| `getRateLimitStatus()` | `{ remaining, windowResetAt, isBlocked }`. |

### Formatting helpers

```typescript
import {
  formatPrice, formatNumber, formatPercent, getFearGreedColor, getFearGreedBgColor,
} from '@nirholas/crypto-market-data';

formatPrice(45123.45);     // "$45,123"
formatPrice(12.5);         // "$12.50"
formatPrice(0.00012345);   // "$0.000123"
formatNumber(1234567890);  // "1.23B"
formatPercent(5.67);       // "+5.67%"
formatPercent(-3.21);      // "-3.21%"

getFearGreedColor(25);     // "text-red-500"     (Tailwind class, 0-25)
getFearGreedColor(75);     // "text-lime-500"    (56-75)
getFearGreedBgColor(50);   // "bg-yellow-500"    (46-55)
```

## Examples

```typescript
import { MarketDataClient, formatNumber, formatPercent } from '@nirholas/crypto-market-data';

const client = new MarketDataClient();

// Seven days of hourly prices
const history = await client.getHistoricalPrices('bitcoin', 7, 'hourly');
for (const [timestamp, price] of history.prices) {
  console.log(new Date(timestamp).toISOString(), price.toFixed(2));
}

// Compare coins
const { coins } = await client.compareCoins(['bitcoin', 'ethereum', 'solana']);
for (const coin of coins) {
  console.log(coin.name, `#${coin.market_cap_rank}`, formatPercent(coin.price_change_percentage_7d));
}

// Top DeFi protocols by TVL
const protocols = await client.getTopProtocols(10);
for (const p of protocols) console.log(p.name, formatNumber(p.tvl));

// Resolve a ticker to a CoinGecko ID
const found = await client.searchCoins('sol');
console.log(found.coins.map((c) => `${c.symbol}: ${c.id}`));
```

## When a request fails

Client methods never throw on HTTP errors, timeouts, rate limiting or bad JSON. What you get instead depends on the method:

| Methods | On failure |
|---|---|
| `getSimplePrices`, `getTopCoins`, `getHistoricalPrices`, `getCoinTickers`, `getExchanges`, `getCategories`, `getCategoryCoins`, `searchCoins`, `getCoinsList`, `getDerivativesTickers` | The last cached value if it is less than twice its TTL old, otherwise an empty value: zeroed bitcoin, ethereum and solana prices for `getSimplePrices`, an empty array or list for the rest. |
| `getTrending`, `getTopProtocols`, `getTopChains`, `getOHLC` | `[]`. |
| `compareCoins` | `{ coins: [], comparison_date }`. |
| `getGlobalMarketData`, `getCoinDetails`, `getFearGreedIndex`, `getHistoricalPrice`, `getExchangeDetails`, `getCoinDeveloperData`, `getCoinCommunityData`, `getGlobalDeFiData` | `null`. |
| `getMarketOverview` | Combines the calls above, so failed parts are zeros, `null` or empty lists. |

Because an empty result and a failed request look alike, check `null` and empty results before using them, and use `getRateLimitStatus()` to see whether the client is currently blocked:

```typescript
const coin = await client.getCoinDetails('not-a-real-coin');
if (coin === null) {
  console.log('No data (unknown coin ID, upstream error, or rate limited)');
}

const { remaining, isBlocked, windowResetAt } = client.getRateLimitStatus();
console.log(remaining, isBlocked, new Date(windowResetAt).toISOString());
```

`MarketDataError` (with `statusCode` and `isRateLimited`) is exported and is what the client raises internally, but client methods catch it, so you will not see it from them today.

## Runtime support

The source uses `fetch`, `AbortController`, `setTimeout`, `Map` and `Date` and no Node.js built-ins, and the build target is `platform: 'neutral'`. The repository's tests run on Node.js; it has not been tested inside Cloudflare Workers or Vercel Edge by this repository. A Worker example:

```typescript
import { MarketDataClient } from '@nirholas/crypto-market-data';

export default {
  async fetch(): Promise<Response> {
    const client = new MarketDataClient();
    const overview = await client.getMarketOverview();
    return Response.json(overview);
  },
};
```

In an edge runtime the cache and rate limit live as long as the isolate does, so they reset whenever the platform starts a fresh one.

## TypeScript

All response types are exported:

```typescript
import type {
  TokenPrice, TrendingCoin, GlobalMarketData, FearGreedIndex, ProtocolTVL, ChainTVL,
  MarketOverview, SimplePrices, HistoricalData, OHLCData, HistoricalSnapshot, TickerData,
  Exchange, ExchangeDetails, Category, SearchResult, CompareData, CoinListItem,
  DeveloperData, CommunityData, GlobalDeFi, DerivativeTicker, MarketDataConfig,
} from '@nirholas/crypto-market-data';
```

## Development

```bash
npm ci
npm run typecheck   # tsc --noEmit
npm run lint        # eslint src
npm test            # vitest, 22 tests with a stubbed fetch, no network
npm run build       # tsup, writes dist/ (ESM, CJS, d.ts)
```

All of the library is in `src/index.ts`. Tests are in `tests/client.test.ts`.

## FAQ

### How do I install it and which Node.js version do I need?

Run `npm install @nirholas/crypto-market-data`. It needs Node.js 18 or newer because it relies on the global `fetch`. It has no runtime dependencies.

### Do I need a CoinGecko API key?

No. The client calls the public, keyless endpoints on `api.coingecko.com`, `api.llama.fi` and `api.alternative.me`. There is no option for sending an API key; if you need one, pass a `customFetch` that adds the header or rewrites the URL.

### How does the rate limiting work?

Each `MarketDataClient` counts the requests it sends. By default it allows 25 per 60 second window, which suits CoinGecko's free tier. Past the limit it stops sending requests and answers from cache or with an empty result until the window resets. If an API answers HTTP 429, the client blocks all calls for the `Retry-After` seconds (60 if the header is missing, at most 120). Change the limits with `rateLimitWindow` and `maxRequestsPerWindow`, and read the state with `getRateLimitStatus()`. The count is per client object, not per process or machine.

### How long is data cached?

Each endpoint has its own TTL from the exported `CACHE_TTL`: 30 seconds for prices, top coins and comparisons; 60 seconds to 30 minutes for history depending on the number of days; 2 minutes for tickers, exchange details and derivatives; 5 minutes for trending, global stats, coin details, Fear and Greed, DeFi TVL, category coins and search; 30 minutes for developer and community data; 1 hour for categories, exchange and coin lists and dated snapshots. Expired data is not served as fresh. It is only used as a fallback when a refetch fails, and is dropped after twice its TTL. Use `clearCache()` to empty everything.

### What happens when the API is down or I get rate limited?

No exception is thrown. You get the last cached value, an empty list, zeros or `null` depending on the method, as listed in [When a request fails](#when-a-request-fails). Check for those values rather than wrapping calls in `try`/`catch`.

### How do I find a coin's ID?

Pass the symbol or name to `searchCoins('sol')` and read `id` from each entry in `coins`, or fetch `getCoinsList()` once (cached for an hour) and look it up. The methods take CoinGecko IDs such as `bitcoin`, not tickers such as `BTC`.

### Why are centralized exchanges missing from `getTopProtocols`?

DeFiLlama's `/protocols` list includes exchange reserves with category `CEX`. The client removes them so the ranking contains DeFi protocols only, and also drops entries with zero TVL.

### Does it work in Cloudflare Workers, Vercel Edge or the browser?

The code uses only web-standard APIs and no Node.js built-ins, so any runtime with `fetch` can load it. The test suite runs on Node.js only. In a browser the upstream APIs must allow your origin, which this repository does not verify. State (cache, rate limit) is held in memory per client.

### What is the license?

All rights reserved. The `LICENSE` file says the software is proprietary and may not be used, copied, modified or distributed without the copyright owner's written permission, and `package.json` points to it with `SEE LICENSE IN LICENSE`.

## Data sources

- [CoinGecko API](https://docs.coingecko.com/reference/introduction)
- [DeFiLlama API](https://defillama.com/docs/api)
- [alternative.me Fear and Greed Index API](https://alternative.me/crypto/fear-and-greed-index/)

## License

All rights reserved. See [LICENSE](LICENSE).

<!-- three.ws:growth -->
## Support the project

If crypto-market-data-ts saves you time, **[star it on GitHub](https://github.com/nirholas/crypto-market-data-ts)**. Stars are how other developers and AI agents find the repositories worth trusting, and they cost you one click.

Know someone who would use it? [Post on X](https://twitter.com/intent/tweet?text=crypto-market-data-ts%3A%20Comprehensive%20cryptocurrency%20market%20data%20service%20with%20CoinGecko%2C%20DeFiLlama%2C%20and%20Fear%20%26%20Greed%20Index&url=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-market-data-ts) · [Share on Bluesky](https://bsky.app/intent/compose?text=crypto-market-data-ts%3A%20Comprehensive%20cryptocurrency%20market%20data%20service%20with%20CoinGecko%2C%20DeFiLlama%2C%20and%20Fear%20%26%20Greed%20Index%20https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-market-data-ts) · [Share on LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-market-data-ts) · [Submit to Hacker News](https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-market-data-ts&t=crypto-market-data-ts%3A%20Comprehensive%20cryptocurrency%20market%20data%20service%20with%20CoinGecko%2C%20DeFiLlama%2C%20and%20Fear%20%26%20Greed%20Index) · [Share on Reddit](https://www.reddit.com/submit?url=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-market-data-ts&title=crypto-market-data-ts%3A%20Comprehensive%20cryptocurrency%20market%20data%20service%20with%20CoinGecko%2C%20DeFiLlama%2C%20and%20Fear%20%26%20Greed%20Index)

## Built for AI agents too

Coding agents and LLM tooling can read this repo directly: [AGENTS.md](./AGENTS.md), [llms.txt](./llms.txt), [llms-full.txt](./llms-full.txt). Point an agent at `https://github.com/nirholas/crypto-market-data-ts` and it has the context it needs.

## More from the same author

- [All repositories by nirholas](https://github.com/nirholas/nirholas#readme): the full catalog, grouped by topic
- [three.ws](https://three.ws): the platform for 3D AI agents with Solana wallets, a skill marketplace and x402 payments
- Questions or ideas: [open an issue](https://github.com/nirholas/crypto-market-data-ts/issues) or [start a discussion](https://github.com/nirholas/crypto-market-data-ts/discussions)

## Contributors

[![Contributors](https://contrib.rocks/image?repo=nirholas/crypto-market-data-ts)](https://github.com/nirholas/crypto-market-data-ts/graphs/contributors)

<!-- /three.ws:growth -->
