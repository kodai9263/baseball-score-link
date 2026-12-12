import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAppleBillingConfig } from '../../supabase/functions/_shared/apple-config.ts';

const privateKey = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
beforeEach(() => {
  vi.stubEnv('SCORE_APPLE_ENABLED', 'true');
  vi.stubEnv('SCORE_APPLE_APP_ID', '123');
  vi.stubEnv('SCORE_APPLE_GROUP_ID', '456');
  vi.stubEnv('SCORE_APPLE_KEY_ID', 'ABCDEFGHIJ');
  vi.stubEnv('SCORE_APPLE_ISSUER_ID', '10000000-0000-0000-0000-000000000001');
  vi.stubEnv('SCORE_APPLE_ENVIRONMENT', 'Production');
  vi.stubEnv('SCORE_APPLE_PRIVATE_KEY', privateKey);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('Apple購入設定の鍵検証', async () => {
  it('実際のP-256 PKCS8鍵とエスケープした改行を扱う', async () => {
    expect((await getAppleBillingConfig())?.privateKey).toBe(privateKey);
    vi.stubEnv('SCORE_APPLE_PRIVATE_KEY', privateKey.replace(/\n/g, '\\n'));
    expect((await getAppleBillingConfig())?.privateKey).toBe(privateKey);
  });
  it('ファイル名だけの入力を拒否し、入力値をログに出さない', async () => {
    vi.stubEnv('SCORE_APPLE_PRIVATE_KEY', 'SubscriptionKey_TEST.p8');
    expect(await getAppleBillingConfig()).toBeNull();
    expect(console.error).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenNthCalledWith(1, 'score_apple_key_format_detail', 'missing_begin_marker');
    expect(console.error).toHaveBeenNthCalledWith(2, 'score_apple_config_invalid', 'private_key_format');
  });
  it('PEMの外形があっても壊れた鍵は拒否する', async () => {
    vi.stubEnv('SCORE_APPLE_PRIVATE_KEY', '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----');
    expect(await getAppleBillingConfig()).toBeNull();
    expect(console.error).toHaveBeenCalledExactlyOnceWith('score_apple_config_invalid', 'private_key_parse');
  });
  it('ES256に使えない曲線の鍵を拒否する', async () => {
    const wrong = generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    vi.stubEnv('SCORE_APPLE_PRIVATE_KEY', wrong);
    expect(await getAppleBillingConfig()).toBeNull();
    expect(console.error).toHaveBeenCalledExactlyOnceWith('score_apple_config_invalid', 'private_key_parse');
  });
  it('RSA秘密キーをECDSA鍵として受け入れない', async () => {
    const wrong = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    vi.stubEnv('SCORE_APPLE_PRIVATE_KEY', wrong);
    expect(await getAppleBillingConfig()).toBeNull();
  });
  it('購入検証が無効なら正しい鍵があっても設定を返さない', async () => {
    vi.stubEnv('SCORE_APPLE_ENABLED', 'false');
    expect(await getAppleBillingConfig()).toBeNull();
  });
});
