import { createClient } from '@supabase/supabase-js';
import { verifyApplePurchase } from '../_shared/apple-verification.ts';
import { AppleBillingError } from '../_shared/apple-types.ts';
import { APPLE_ACCOUNT_TOKEN_PATTERN, getAppleBillingConfig } from '../_shared/apple-config.ts';
import {body,headers,json} from '../_shared/http.ts';
Deno.serve(async request=>{
  if(request.method==='OPTIONS')return new Response(null,{headers});
  if(request.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
  const authorization=request.headers.get('Authorization');
  if(!authorization?.startsWith('Bearer '))return json({error:'AUTH_REQUIRED'},401);
  const url=Deno.env.get('SUPABASE_URL')!;
  const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await client.auth.getUser(authorization.slice(7));
  if(authError||!user)return json({error:'AUTH_REQUIRED'},401);
  try{
    const input=await body(request);
    if(typeof input.teamId!=='string'||!APPLE_ACCOUNT_TOKEN_PATTERN.test(input.teamId))return json({error:'INVALID_TEAM'},400);
    if(!await getAppleBillingConfig())return json({error:'not_configured'},503);
    const {data:token,error}=await client.rpc('score_prepare_purchase',{p_team:input.teamId});
    if(error||typeof token!=='string')return json({error:error?.message.includes('BILLING_OWNER_MISMATCH')?'account_mismatch':'FORBIDDEN'},403);
    if(input.action==='prepare'){const plan=await client.rpc('score_team_plan',{p_team:input.teamId});if(plan.error)return json({error:'PLAN_UNAVAILABLE'},503);if(plan.data?.active)return json({error:'ALREADY_SUBSCRIBED'},409);return json({appAccountToken:token});}
    if(input.action!=='verify'||typeof input.transactionId!=='string')return json({error:'INVALID_PURCHASE'},400);
    const verified=await verifyApplePurchase({transactionId:input.transactionId},token);
    const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
    const saved=await service.rpc('score_apply_apple_subscription',{p_value:verified,p_user:user.id,p_team:input.teamId});
    if(saved.error)return json({error:'SAVE_FAILED'},503);
    return json({verified:true});
  }catch(error){
    if(error instanceof AppleBillingError)return json({error:error.code},error.status);
    // SDK例外・秘密鍵・購入署名・メールアドレスはログに出さない。
    return json({error:'VERIFICATION_FAILED'},503);
  }
});
