import process from "node:process";
import type { AppleBillingConfig } from './apple-types.ts';
export const APPLE_ACCOUNT_TOKEN_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PRODUCT_ID='com.kodai.baseballscorelink.team.monthly';
function invalidConfig(reason: 'metadata' | 'private_key_format' | 'private_key_parse' | 'crypto_not_supported'): null {
  // 設定値・秘密キー・例外の本文は出さず、運用上必要な分類だけを記録する。
  console.error('score_apple_config_invalid', reason);
  return null;
}
export function isAppleEnvironmentAllowed(environment:string,token:string,configured:string,reviewTokens:string[]) {
  return environment===configured || (environment==='Sandbox'&&configured==='Production'&&reviewTokens.includes(token.toLowerCase()));
}
export async function getAppleBillingConfig():Promise<AppleBillingConfig|null> {
  const env=process.env;
  if(env.SCORE_APPLE_ENABLED!=='true')return null;
  const appId=env.SCORE_APPLE_APP_ID??'';
  const group=env.SCORE_APPLE_GROUP_ID??'';
  const keyId=env.SCORE_APPLE_KEY_ID??'';
  const issuerId=env.SCORE_APPLE_ISSUER_ID??'';
  const privateKey=(env.SCORE_APPLE_PRIVATE_KEY??'').replace(/\\n/g,'\n');
  const environment=env.SCORE_APPLE_ENVIRONMENT??'Production';
  if(!/^\d{1,16}$/.test(appId)||!Number.isSafeInteger(Number(appId))||Number(appId)<=0||!/^\d{1,32}$/.test(group)
    || !/^[A-Z0-9]{10}$/.test(keyId)||!APPLE_ACCOUNT_TOKEN_PATTERN.test(issuerId)
    || !['Production','Sandbox'].includes(environment))return invalidConfig('metadata');
  if (!/^\s*-----BEGIN PRIVATE KEY-----\s+[A-Za-z0-9+/=\s]+\s+-----END PRIVATE KEY-----\s*$/.test(privateKey)) {
    // 固定分類のみ。鍵本文や入力された文字をログへ含めない。
    console.error('score_apple_key_format_detail',
      !privateKey.includes('-----BEGIN PRIVATE KEY-----') ? 'missing_begin_marker' :
      !privateKey.includes('-----END PRIVATE KEY-----') ? 'missing_end_marker' :
      !/^\s*-----BEGIN PRIVATE KEY-----/.test(privateKey) || !/-----END PRIVATE KEY-----\s*$/.test(privateKey) ? 'extra_outer_text' :
      'invalid_body_or_linebreak');
    return invalidConfig('private_key_format');
  }
  try {
    // Node互換APIの未実装部分を避け、標準Web CryptoでPKCS8のP-256鍵を検証する。
    // 異なる曲線・RSA・壊れた鍵はimportKeyが拒否する。秘密キーを再出力しない。
    const encoded=privateKey.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
    const bytes=Uint8Array.from(atob(encoded), character=>character.charCodeAt(0));
    await crypto.subtle.importKey('pkcs8',bytes,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  }catch(error){
    if (error instanceof Error && (error.name === 'NotSupportedError' || error.name === 'NotImplementedError')) return invalidConfig('crypto_not_supported');
    return invalidConfig('private_key_parse');
  }
  return {environment:environment as 'Production'|'Sandbox',bundleId:'com.kodai.baseballscorelink',appAppleId:Number(appId),
    subscriptionGroupId:group,products:{monthly:PRODUCT_ID},keyId,issuerId,privateKey,
    sandboxReviewAccountTokens:(env.SCORE_APPLE_SANDBOX_TOKENS??'').split(',').map(x=>x.trim().toLowerCase()).filter(x=>APPLE_ACCOUNT_TOKEN_PATTERN.test(x))};
}
