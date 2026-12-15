import { describe, expect, it } from 'vitest';
import { authOptions } from '../../src/lib/auth';

describe('NextAuth session identity', () => {
    it('exposes the stable token subject as the client account ID', async () => {
        const sessionCallback = authOptions.callbacks?.session;
        expect(sessionCallback).toBeTypeOf('function');

        const session = {
            user: { name: 'Cache Tester', email: 'cache@example.test' },
            expires: '2099-01-01T00:00:00.000Z',
        };
        const result = await sessionCallback!({
            session,
            token: { sub: 'account-42' },
        } as never);

        expect((result.user as { id?: string } | undefined)?.id).toBe('account-42');
    });
});
