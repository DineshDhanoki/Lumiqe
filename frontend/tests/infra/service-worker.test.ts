import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

type WorkerEvent = { request: Request; respondWith: (response: Promise<Response>) => void; waitUntil: (work: Promise<unknown>) => void };

function worker() {
    const listeners = new Map<string, (event: any) => void>();
    const entries = new Map<string, Response>();
    const deleted: string[] = [];
    const cache = {
        addAll: vi.fn(async () => {}),
        put: vi.fn(async (request: Request, response: Response) => { entries.set(request.url, response); }),
    };
    const caches = {
        open: vi.fn(async () => cache),
        keys: vi.fn(async () => ['lumiqe-v2', 'other-app', 'lumiqe-public-v3']),
        delete: vi.fn(async (name: string) => { deleted.push(name); return true; }),
        match: vi.fn(async (request: Request) => entries.get(request.url)),
    };
    const fetchMock = vi.fn(async () => new Response('fresh'));
    const self = {
        location: { origin: 'https://lumiqe.test' },
        addEventListener: (name: string, callback: (event: any) => void) => listeners.set(name, callback),
        clients: { claim: vi.fn() },
        skipWaiting: vi.fn(),
    };
    const script = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8');
    runInNewContext(script, { self, caches, fetch: fetchMock, URL, Response, JSON, Promise });

    async function dispatchFetch(path: string, response?: Response) {
        if (response) fetchMock.mockResolvedValueOnce(response);
        let handled: Promise<Response> | undefined;
        const pending: Promise<unknown>[] = [];
        listeners.get('fetch')!({
            request: new Request(`https://lumiqe.test${path}`),
            respondWith: (value: Promise<Response>) => { handled = value; },
            waitUntil: (work: Promise<unknown>) => { pending.push(work); },
        } satisfies WorkerEvent);
        const result = handled ? await handled : undefined;
        await Promise.all(pending);
        return result;
    }

    return { listeners, caches, cache, deleted, fetchMock, dispatchFetch };
}

describe('service worker cache privacy', () => {
    it('deletes the vulnerable old cache on activation', async () => {
        const { listeners, deleted } = worker();
        let work: Promise<unknown> | undefined;
        listeners.get('activate')!({ waitUntil: (value: Promise<unknown>) => { work = value; } });
        await work;
        expect(deleted).toEqual(['lumiqe-v2']);
    });

    it('never handles personal API responses or account pages, even when offline', async () => {
        const { dispatchFetch, caches, fetchMock } = worker();
        for (const path of ['/api/proxy/auth/me', '/api/proxy/wishlist', '/api/proxy/wardrobe', '/api/proxy/outfits/saved', '/api/proxy/referral/code', '/api/proxy/skin-profiles', '/account']) {
            expect(await dispatchFetch(path)).toBeUndefined();
        }
        expect(caches.match).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('caches public build assets but respects no-store', async () => {
        const { dispatchFetch, cache } = worker();
        await dispatchFetch('/_next/static/chunk.js', new Response('public'));
        expect(cache.put).toHaveBeenCalledTimes(1);
        await dispatchFetch('/_next/static/private.js', new Response('private', { headers: { 'Cache-Control': 'private, no-store' } }));
        expect(cache.put).toHaveBeenCalledTimes(1);
    });
});
