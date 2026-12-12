import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppleClients } from '../../supabase/functions/_shared/apple-clients.ts';
import type { AppleBillingConfig } from '../../supabase/functions/_shared/apple-types.ts';
const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const config: AppleBillingConfig = { environment: 'Sandbox', bundleId: 'com.kodai.baseballscorelink', appAppleId: 6845943422,
  subscriptionGroupId: '22691315', products: { monthly: 'com.kodai.baseballscorelink.team.monthly' }, keyId: 'ABCDEFGHIJ',
  issuerId: '10000000-0000-0000-0000-000000000001', privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), sandboxReviewAccountTokens: [] };
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe('Apple接続先と署名の分離', () => {
  it('Apple APIだけに有効なES256トークンを渡す', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ signedTransactionInfo: 'signed' }));
    vi.stubGlobal('fetch', fetcher);
    await createAppleClients(config).client.getTransactionInfo('123');
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://api.storekit-sandbox.apple.com/inApps/v1/transactions/123');
    expect(init.redirect).toBe('error');
    const [header, payload, signature] = init.headers.Authorization.slice(7).split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toMatchObject({ alg: 'ES256', kid: config.keyId });
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    expect(claims).toMatchObject({ iss: config.issuerId, bid: config.bundleId, aud: 'appstoreconnect-v1' });
    expect(claims.exp - claims.iat).toBe(300);
    expect(verify('sha256', Buffer.from(`${header}.${payload}`), { key: pair.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true);
  });
  it('Vercelへ秘密キーやApple認証トークンを渡さない', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ payload: { transactionId: '123' } }));
    vi.stubGlobal('fetch', fetcher);
    await createAppleClients(config).verifier.verifyAndDecodeTransaction('signed');
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://baseball-score-link.vercel.app/api/apple-signed-data');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ kind: 'transaction', signedPayload: 'signed', environment: 'Sandbox' });
  });
  it('検証サービスのエラーや不完全な応答を成功としない', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('', { status: 400 })).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(Response.json({}));
    vi.stubGlobal('fetch', fetcher);
    const verifier = createAppleClients(config).verifier;
    await expect(verifier.verifyAndDecodeTransaction('signed')).rejects.toMatchObject({ code: 'invalid_purchase' });
    await expect(verifier.verifyAndDecodeTransaction('signed')).rejects.toMatchObject({ code: 'verification_unavailable' });
    await expect(verifier.verifyAndDecodeTransaction('signed')).rejects.toMatchObject({ code: 'verification_unavailable' });
  });
  it('取引IDによるURLの書き換えを拒否する', async () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    expect(() => createAppleClients(config).client.getTransactionInfo('../notifications/test')).toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('Appleのエラー番号を保持し、診断ログへ取引IDや応答本文を含めない', async () => {
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errorCode: 4040010, errorMessage: 'private response' }, { status: 404 })));
    await expect(createAppleClients(config).client.getTransactionInfo('987654321')).rejects.toMatchObject({ httpStatusCode: 404, apiError: 4040010 });
    expect(logger).toHaveBeenCalledExactlyOnceWith('score_apple_api_failed', 'Sandbox', 'transaction', 404, 4040010);
  });
});
