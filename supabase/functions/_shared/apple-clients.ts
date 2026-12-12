import { APIException, type JWSTransactionDecodedPayload, type JWSRenewalInfoDecodedPayload, type ResponseBodyV2DecodedPayload, type TransactionInfoResponse, type StatusResponse } from '@apple/app-store-server-library';
import { AppleBillingError, type AppleBillingConfig } from './apple-types.ts';

const VERIFIER_URL='https://baseball-score-link.vercel.app/api/apple-signed-data';
const base64url=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const encode=(value:unknown)=>base64url(new TextEncoder().encode(JSON.stringify(value)));

async function appleAuthorization(config:AppleBillingConfig) {
  const pem=config.privateKey.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const now=Math.floor(Date.now()/1000);
  const body=`${encode({alg:'ES256',kid:config.keyId,typ:'JWT'})}.${encode({iss:config.issuerId,iat:now,exp:now+300,aud:'appstoreconnect-v1',bid:config.bundleId})}`;
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(body));
  return `${body}.${base64url(new Uint8Array(signature))}`;
}

export function createAppleClients(config:AppleBillingConfig) {
  async function verify<T>(kind:string,signedPayload:string):Promise<T> {
    const response=await fetch(VERIFIER_URL,{method:'POST',redirect:'error',signal:AbortSignal.timeout(13_000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,signedPayload,environment:config.environment})});
    if(response.status===400)throw new AppleBillingError('invalid_purchase');
    if(!response.ok)throw new AppleBillingError('verification_unavailable');
    const result=await response.json();
    if(!result?.payload||typeof result.payload!=='object')throw new AppleBillingError('verification_unavailable');
    return result.payload as T;
  }
  async function api<T>(path:string):Promise<T> {
    const host=config.environment==='Sandbox'?'https://api.storekit-sandbox.apple.com':'https://api.storekit.apple.com';
    const response=await fetch(`${host}/inApps/v1/${path}`,{redirect:'error',signal:AbortSignal.timeout(12_000),headers:{Authorization:`Bearer ${await appleAuthorization(config)}`}});
    const result=await response.json().catch(()=>null);
    if(!response.ok){
      // URL末尾の取引ID・認証トークン・応答本文はログに出さない。
      console.error('score_apple_api_failed',config.environment,path.startsWith('transactions/')?'transaction':'subscription',response.status,typeof result?.errorCode==='number'?result.errorCode:'no_code');
      throw new APIException(response.status,typeof result?.errorCode==='number'?result.errorCode:undefined);
    }
    if(!result||typeof result!=='object')throw new AppleBillingError('verification_unavailable');
    return result as T;
  }
  const transactionId=(value:string)=>{if(!/^\d{1,64}$/.test(value))throw new AppleBillingError('invalid_purchase');return value;};
  return {
    config,
    verifier:{
      verifyAndDecodeTransaction:(jws:string)=>verify<JWSTransactionDecodedPayload>('transaction',jws),
      verifyAndDecodeRenewalInfo:(jws:string)=>verify<JWSRenewalInfoDecodedPayload>('renewal',jws),
      verifyAndDecodeNotification:(jws:string)=>verify<ResponseBodyV2DecodedPayload>('notification',jws),
    },
    client:{
      getTransactionInfo:(id:string)=>api<TransactionInfoResponse>(`transactions/${transactionId(id)}`),
      getAllSubscriptionStatuses:(id:string)=>api<StatusResponse>(`subscriptions/${transactionId(id)}`),
    },
  };
}
