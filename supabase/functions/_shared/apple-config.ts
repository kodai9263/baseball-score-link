import process from "node:process";
import { createPrivateKey } from 'node:crypto';
import type { AppleBillingConfig } from './apple-types.ts';
export const APPLE_ACCOUNT_TOKEN_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PRODUCT_ID='com.kodai.baseballscorelink.team.monthly';
export function isAppleEnvironmentAllowed(environment:string,token:string,configured:string,reviewTokens:string[]) {
  return environment===configured || (environment==='Sandbox'&&configured==='Production'&&reviewTokens.includes(token.toLowerCase()));
}
export function getAppleBillingConfig():AppleBillingConfig|null {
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
    || !['Production','Sandbox'].includes(environment))return null;
  try{const key=createPrivateKey(privateKey);if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')return null;}catch{return null;}
  return {environment:environment as 'Production'|'Sandbox',bundleId:'com.kodai.baseballscorelink',appAppleId:Number(appId),
    subscriptionGroupId:group,products:{monthly:PRODUCT_ID},keyId,issuerId,privateKey,
    sandboxReviewAccountTokens:(env.SCORE_APPLE_SANDBOX_TOKENS??'').split(',').map(x=>x.trim().toLowerCase()).filter(x=>APPLE_ACCOUNT_TOKEN_PATTERN.test(x))};
}
