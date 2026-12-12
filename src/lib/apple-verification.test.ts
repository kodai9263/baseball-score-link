import {beforeEach,describe,it,expect,vi} from 'vitest';
import { APIException } from '@apple/app-store-server-library';
const mocks=vi.hoisted(()=>({transaction:vi.fn(),renewal:vi.fn(),notification:vi.fn(),info:vi.fn(),statuses:vi.fn()}));
vi.mock('../../supabase/functions/_shared/apple-clients.ts',()=>({createAppleClients:(config:unknown)=>({config,verifier:{verifyAndDecodeTransaction:mocks.transaction,verifyAndDecodeRenewalInfo:mocks.renewal,verifyAndDecodeNotification:mocks.notification},client:{getTransactionInfo:mocks.info,getAllSubscriptionStatuses:mocks.statuses}})}));
vi.mock('../../supabase/functions/_shared/apple-config.ts',async original=>{
  const actual=await original<typeof import('../../supabase/functions/_shared/apple-config.ts')>();
  return {...actual,getAppleBillingConfig:()=>config};
});
import {normalizeVerifiedAppleTransaction,verifyApplePurchase} from '../../supabase/functions/_shared/apple-verification.ts';
import type {AppleBillingConfig} from '../../supabase/functions/_shared/apple-types.ts';
const owner='10000000-0000-0000-0000-000000000001';
const config:AppleBillingConfig={environment:'Production',sandboxReviewAccountTokens:[],bundleId:'com.kodai.baseballscorelink',appAppleId:123,subscriptionGroupId:'456',products:{monthly:'com.kodai.baseballscorelink.team.monthly'},keyId:'KEY',issuerId:'ISSUER',privateKey:'test-only'};
const now=Date.now();
const transaction={bundleId:config.bundleId,environment:'Production',subscriptionGroupIdentifier:'456',productId:config.products.monthly,type:'Auto-Renewable Subscription',inAppOwnershipType:'PURCHASED',transactionId:'123',originalTransactionId:'120',appAccountToken:owner,purchaseDate:now-1000,expiresDate:now+3600000,signedDate:now};
const jws='e30.e30.signature';
beforeEach(()=>{vi.clearAllMocks();config.sandboxReviewAccountTokens=[];mocks.transaction.mockResolvedValue({...transaction});mocks.info.mockResolvedValue({signedTransactionInfo:jws});mocks.statuses.mockResolvedValue({environment:'Production',bundleId:config.bundleId,appAppleId:123,data:[{subscriptionGroupIdentifier:'456',lastTransactions:[{originalTransactionId:'120',status:1,signedTransactionInfo:jws}]}]});});
describe('Appleの検証後データの制約',()=>{
 it('正しいスコア商品の取引だけを正規化する',()=>{expect(normalizeVerifiedAppleTransaction(transaction,config).appAccountToken).toBe(owner);});
 it.each([{bundleId:'app.carpool.mobile'},{productId:'other'},{environment:'Sandbox'},{subscriptionGroupIdentifier:'999'},{appAccountToken:'bad'},{inAppOwnershipType:'FAMILY_SHARED'},{expiresDate:0},{signedDate:now+3600000}])('別アプリ・商品・環境・不正な日時を拒否 %j',change=>{expect(()=>normalizeVerifiedAppleTransaction({...transaction,...change},config)).toThrow();});
 it('他アカウントの購入を拒否する',async()=>{await expect(verifyApplePurchase({transactionId:'123'},'20000000-0000-0000-0000-000000000002')).rejects.toMatchObject({code:'account_mismatch'});expect(mocks.statuses).not.toHaveBeenCalled();});
 it('古い取引の再送でも現在の返金状態を採用する',async()=>{mocks.transaction.mockResolvedValueOnce(transaction).mockResolvedValueOnce({...transaction,revocationDate:now});mocks.statuses.mockResolvedValue({environment:'Production',bundleId:config.bundleId,appAppleId:123,data:[{subscriptionGroupIdentifier:'456',lastTransactions:[{originalTransactionId:'120',status:5,signedTransactionInfo:jws}]}]});expect((await verifyApplePurchase({transactionId:'123'},owner)).status).toBe('revoked');expect(mocks.statuses).toHaveBeenCalledWith('120');});
 it('Apple APIの障害を購入成功にしない',async()=>{mocks.statuses.mockRejectedValue(new Error('network'));await expect(verifyApplePurchase({transactionId:'123'},owner)).rejects.toMatchObject({code:'verification_unavailable'});});
 it('署名検証失敗では契約状態を取得しない',async()=>{mocks.transaction.mockRejectedValue(new Error('invalid signature'));await expect(verifyApplePurchase({transactionId:'123'},owner)).rejects.toThrow();expect(mocks.statuses).not.toHaveBeenCalled();});
 it('公開前のProduction 401は許可済みアカウントだけSandboxで再検証する',async()=>{
  config.sandboxReviewAccountTokens=[owner];
  mocks.info.mockRejectedValueOnce(new APIException(401));
  mocks.transaction.mockResolvedValue({...transaction,environment:'Sandbox'});
  mocks.statuses.mockResolvedValue({environment:'Sandbox',bundleId:config.bundleId,data:[{subscriptionGroupIdentifier:'456',lastTransactions:[{originalTransactionId:'120',status:1,signedTransactionInfo:jws}]}]});
  expect(await verifyApplePurchase({transactionId:'123'},owner)).toMatchObject({environment:'Sandbox',status:'active',appAccountToken:owner});
  expect(mocks.info).toHaveBeenCalledTimes(2);
 });
 it('許可されていないアカウントの401でSandboxへ切り替えない',async()=>{
  mocks.info.mockRejectedValueOnce(new APIException(401));
  await expect(verifyApplePurchase({transactionId:'123'},owner)).rejects.toMatchObject({code:'verification_unavailable'});
  expect(mocks.info).toHaveBeenCalledTimes(1);expect(mocks.transaction).not.toHaveBeenCalled();
 });
 it('401から切り替えても別所有者の購入を拒否する',async()=>{
  config.sandboxReviewAccountTokens=[owner];mocks.info.mockRejectedValueOnce(new APIException(401));
  mocks.transaction.mockResolvedValue({...transaction,environment:'Sandbox',appAccountToken:'20000000-0000-0000-0000-000000000002'});
  await expect(verifyApplePurchase({transactionId:'123'},owner)).rejects.toMatchObject({code:'account_mismatch'});
  expect(mocks.statuses).not.toHaveBeenCalled();
 });
});
