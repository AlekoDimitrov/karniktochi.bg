import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCartLines } from '../src/scripts/cart-lines';

const line = { v1: { id: 'v1', stock: 2 } };
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const run = async (ids: string[]) => {
  const p = fetchCartLines(ids);
  await vi.runAllTimersAsync();
  return p;
};

describe('fetchCartLines', () => {
  it('tries once more when the first request fails (no connection, or a server error)', async () => {
    for (const failure of [() => Promise.reject(new TypeError('offline')), async () => new Response('{}', { status: 503 })]) {
      const fetchSpy = vi.fn().mockImplementationOnce(failure).mockImplementation(async () => Response.json(line));
      vi.stubGlobal('fetch', fetchSpy);
      expect(await run(['v1'])).toEqual(line);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    }
  });

  it('gives up after the second failure, and doesn’t repeat a request the server refused', async () => {
    const down = vi.fn(async () => new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', down);
    expect(await run(['v1'])).toBeNull();
    expect(down).toHaveBeenCalledTimes(2);
    const refused = vi.fn(async () => new Response('{}', { status: 400 }));
    vi.stubGlobal('fetch', refused);
    expect(await run(['v1'])).toBeNull();
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('asks nothing for ids that can’t be variant ids', async () => {
    const none = vi.fn();
    vi.stubGlobal('fetch', none);
    expect(await run(['<b>', 'Главна'])).toEqual({});
    expect(none).not.toHaveBeenCalled();
  });
});
