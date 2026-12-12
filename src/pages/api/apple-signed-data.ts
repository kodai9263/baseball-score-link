import type { NextApiRequest, NextApiResponse } from 'next';
import { Environment, SignedDataVerifier, VerificationException, VerificationStatus } from '@apple/app-store-server-library';
import roots from '../../../supabase/functions/_shared/apple-roots.json';

export const config = { api: { bodyParser: { sizeLimit: '110kb' } }, maxDuration: 20 };
const verifiers = new Map<string, SignedDataVerifier>();

// 証明書検証はNode.js上のApple公式SDKで行う。秘密キー・DB権限は持たない。
// 購入者・商品・現在の契約状態の確認とDB反映はSupabase側で別途行う。
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' }); }
  const input: unknown = req.body;
  if (!input || typeof input !== 'object') return res.status(400).json({ error: 'INVALID_PAYLOAD' });
  const { signedPayload, kind, environment } = input as Record<string, unknown>;
  if (typeof signedPayload !== 'string' || signedPayload.length > 100_000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(signedPayload)
    || !['transaction', 'renewal', 'notification'].includes(String(kind)) || !['Production', 'Sandbox'].includes(String(environment))) {
    return res.status(400).json({ error: 'INVALID_PAYLOAD' });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const env = environment === 'Sandbox' ? Environment.SANDBOX : Environment.PRODUCTION;
    let verifier = verifiers.get(env);
    if (!verifier) {
      verifier = new SignedDataVerifier(roots.map(value => Buffer.from(value, 'base64')), true, env, 'com.kodai.baseballscorelink', 6845943422);
      verifiers.set(env, verifier);
    }
    const work = kind === 'transaction' ? verifier.verifyAndDecodeTransaction(signedPayload)
      : kind === 'renewal' ? verifier.verifyAndDecodeRenewalInfo(signedPayload) : verifier.verifyAndDecodeNotification(signedPayload);
    const payload = await Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 12_000); })]);
    return res.status(200).json({ payload });
  } catch (error) {
    // 例外・署名・復号内容はログに出さない。
    const invalid = error instanceof VerificationException && error.status !== VerificationStatus.RETRYABLE_VERIFICATION_FAILURE;
    return res.status(invalid ? 400 : 503).json({ error: invalid ? 'INVALID_SIGNATURE' : 'VERIFICATION_UNAVAILABLE' });
  } finally { clearTimeout(timer); }
}
