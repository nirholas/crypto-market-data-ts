import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MarketDataClient,
  formatNumber,
  formatPercent,
  formatPrice,
  getFearGreedBgColor,
  getFearGreedColor,
} from '../src/index';

type FetchArgs = [input: string | URL | Request, init?: RequestInit];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const sampleCoins = [{ id: 'bitcoin', name: 'Bitcoin', current_price: 100 }];

describe('MarketDataClient fetch handling', () => {
  it('calls the supplied fetch as a plain function, not as a method of the config', async () => {
    // Browsers and Cloudflare Workers throw "Illegal invocation" when the
    // global fetch is called with any `this` other than the global object.
    let receivedThis: unknown = 'unset';
    const customFetch = function (this: unknown): Promise<Response> {
      receivedThis = this;
      return Promise.resolve(jsonResponse(sampleCoins));
    } as unknown as typeof fetch;

    const client = new MarketDataClient({ customFetch });
    await client.getTopCoins(1);

    expect(receivedThis).toBeUndefined();
  });

  it('sends the configured User-Agent and Accept headers', async () => {
    const calls: FetchArgs[] = [];
    const customFetch = (async (...args: FetchArgs) => {
      calls.push(args);
      return jsonResponse(sampleCoins);
    }) as typeof fetch;

    const client = new MarketDataClient({ customFetch, userAgent: 'test-agent/1.0' });
    await client.getTopCoins(1);

    const headers = calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['User-Agent']).toBe('test-agent/1.0');
    expect(headers['Accept']).toBe('application/json');
  });

  it('requests the CoinGecko markets endpoint with the requested limit', async () => {
    const urls: string[] = [];
    const customFetch = (async (input: FetchArgs[0]) => {
      urls.push(String(input));
      return jsonResponse(sampleCoins);
    }) as typeof fetch;

    await new MarketDataClient({ customFetch }).getTopCoins(7);

    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('https://api.coingecko.com/api/v3/coins/markets');
    expect(urls[0]).toContain('per_page=7');
  });
});

describe('MarketDataClient cache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('serves repeat calls inside the TTL from cache', async () => {
    const customFetch = vi.fn(async () => jsonResponse(sampleCoins));
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    await client.getTopCoins(1);
    vi.advanceTimersByTime(20_000);
    await client.getTopCoins(1);

    expect(customFetch).toHaveBeenCalledTimes(1);
    expect(client.getCacheStats().keys).toContain('top-coins-1');
  });

  it('refetches once the TTL has passed', async () => {
    // Prices have a 30 second TTL. At 45 seconds the entry is expired and
    // must not be served as if it were fresh.
    const customFetch = vi.fn(async () => jsonResponse(sampleCoins));
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    await client.getTopCoins(1);
    vi.advanceTimersByTime(45_000);
    await client.getTopCoins(1);

    expect(customFetch).toHaveBeenCalledTimes(2);
  });

  it('falls back to the expired value when the refetch fails', async () => {
    let fail = false;
    const customFetch = vi.fn(async () =>
      fail ? jsonResponse({ error: 'down' }, 500) : jsonResponse(sampleCoins)
    );
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    const first = await client.getTopCoins(1);
    vi.advanceTimersByTime(45_000);
    fail = true;
    const second = await client.getTopCoins(1);

    expect(customFetch).toHaveBeenCalledTimes(2);
    expect(second).toEqual(first);
  });

  it('drops entries older than twice the TTL', async () => {
    let fail = false;
    const customFetch = vi.fn(async () =>
      fail ? jsonResponse({ error: 'down' }, 500) : jsonResponse(sampleCoins)
    );
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    await client.getTopCoins(1);
    vi.advanceTimersByTime(90_000);
    fail = true;

    expect(await client.getTopCoins(1)).toEqual([]);
  });

  it('clearCache empties the cache', async () => {
    const customFetch = vi.fn(async () => jsonResponse(sampleCoins));
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    await client.getTopCoins(1);
    expect(client.getCacheStats().size).toBe(1);
    client.clearCache();
    expect(client.getCacheStats().size).toBe(0);
  });
});

describe('MarketDataClient failure behaviour', () => {
  it('returns null instead of throwing when a detail endpoint answers 404', async () => {
    const customFetch = (async () => jsonResponse({ error: 'not found' }, 404)) as typeof fetch;
    const client = new MarketDataClient({ customFetch });

    expect(await client.getCoinDetails('not-a-coin')).toBeNull();
  });

  it('returns zeroed prices instead of throwing when the price call fails', async () => {
    const customFetch = (async () => jsonResponse({}, 500)) as typeof fetch;
    const client = new MarketDataClient({ customFetch });

    const prices = await client.getSimplePrices();
    expect(prices.bitcoin?.usd).toBe(0);
    expect(client.getCacheStats().size).toBe(0);
  });

  it('stops calling the API after maxRequestsPerWindow and reports it', async () => {
    const customFetch = vi.fn(async () => jsonResponse(sampleCoins));
    const client = new MarketDataClient({
      customFetch: customFetch as unknown as typeof fetch,
      maxRequestsPerWindow: 2,
    });

    await client.getTopCoins(1);
    await client.getTopCoins(2);
    await client.getTopCoins(3);

    expect(customFetch).toHaveBeenCalledTimes(2);
    expect(client.getRateLimitStatus().remaining).toBe(0);
  });

  it('blocks further calls after a 429 and honours Retry-After', async () => {
    const customFetch = vi.fn(
      async () => new Response('slow down', { status: 429, headers: { 'retry-after': '30' } })
    );
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    await client.getTopCoins(1);
    expect(client.getRateLimitStatus().isBlocked).toBe(true);
    await client.getTopCoins(2);

    expect(customFetch).toHaveBeenCalledTimes(1);
  });

  it('does not call the API for a search query shorter than two characters', async () => {
    const customFetch = vi.fn(async () => jsonResponse({}));
    const client = new MarketDataClient({ customFetch: customFetch as unknown as typeof fetch });

    const result = await client.searchCoins('a');

    expect(result).toEqual({ coins: [], exchanges: [], categories: [], nfts: [] });
    expect(customFetch).not.toHaveBeenCalled();
  });
});

describe('MarketDataClient parsing', () => {
  it('unwraps the trending response into a flat coin list', async () => {
    const customFetch = (async () =>
      jsonResponse({ coins: [{ item: { id: 'a' } }, { item: { id: 'b' } }] })) as typeof fetch;
    const trending = await new MarketDataClient({ customFetch }).getTrending();

    expect(trending.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('returns the first Fear and Greed reading with value as a number', async () => {
    // alternative.me sends the value as a string ("72"); the type says number.
    const customFetch = (async () =>
      jsonResponse({ data: [{ value: '72', value_classification: 'Greed' }] })) as typeof fetch;
    const fng = await new MarketDataClient({ customFetch }).getFearGreedIndex();

    expect(fng?.value).toBe(72);
    expect(fng?.value_classification).toBe('Greed');
  });

  it('sorts DeFiLlama protocols by TVL, drops zero TVL and applies the limit', async () => {
    const customFetch = (async () =>
      jsonResponse([
        { name: 'small', tvl: 5 },
        { name: 'zero', tvl: 0 },
        { name: 'big', tvl: 500 },
        { name: 'mid', tvl: 50 },
      ])) as typeof fetch;
    const top = await new MarketDataClient({ customFetch }).getTopProtocols(2);

    expect(top.map((p) => p.name)).toEqual(['big', 'mid']);
  });

  it('leaves centralized exchanges out of the DeFi protocol ranking', async () => {
    // DeFiLlama lists CEX reserves in /protocols with category "CEX".
    const customFetch = (async () =>
      jsonResponse([
        { name: 'Binance CEX', tvl: 900, category: 'CEX' },
        { name: 'Aave', tvl: 500, category: 'Lending' },
        { name: 'Lido', tvl: 400, category: 'Liquid Staking' },
      ])) as typeof fetch;
    const top = await new MarketDataClient({ customFetch }).getTopProtocols(5);

    expect(top.map((p) => p.name)).toEqual(['Aave', 'Lido']);
  });

  it('snaps getOHLC days to the nearest supported value', async () => {
    const urls: string[] = [];
    const customFetch = (async (input: FetchArgs[0]) => {
      urls.push(String(input));
      return jsonResponse([[1, 2, 3, 4, 5]]);
    }) as typeof fetch;

    const ohlc = await new MarketDataClient({ customFetch }).getOHLC('bitcoin', 20);

    expect(urls[0]).toContain('days=14');
    expect(ohlc).toEqual([{ timestamp: 1, open: 2, high: 3, low: 4, close: 5 }]);
  });
});

describe('formatters', () => {
  it('formatPrice picks precision by magnitude', () => {
    expect(formatPrice(45123.45)).toBe('$45,123');
    expect(formatPrice(12.5)).toBe('$12.50');
    expect(formatPrice(0.00012345)).toBe('$0.000123');
    expect(formatPrice(null)).toBe('$0.00');
  });

  it('formatNumber abbreviates with K, M, B and T', () => {
    expect(formatNumber(1_500)).toBe('1.50K');
    expect(formatNumber(2_500_000)).toBe('2.50M');
    expect(formatNumber(3_200_000_000)).toBe('3.20B');
    expect(formatNumber(1.5e12)).toBe('1.50T');
    expect(formatNumber(undefined)).toBe('0');
  });

  it('formatPercent signs positive values', () => {
    expect(formatPercent(2.345)).toBe('+2.35%');
    expect(formatPercent(-1.2)).toBe('-1.20%');
    expect(formatPercent(null)).toBe('0.00%');
  });

  it('maps Fear and Greed values to Tailwind classes', () => {
    expect(getFearGreedColor(10)).toBe('text-red-500');
    expect(getFearGreedColor(50)).toBe('text-yellow-500');
    expect(getFearGreedColor(90)).toBe('text-green-500');
    expect(getFearGreedBgColor(30)).toBe('bg-orange-500');
    expect(getFearGreedBgColor(70)).toBe('bg-lime-500');
  });
});
