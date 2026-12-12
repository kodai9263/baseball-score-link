import { createClient } from '@supabase/supabase-js';
import { verifyAppleNotification } from '../_shared/apple-verification.ts';
import { AppleBillingError } from '../_shared/apple-types.ts';
import {body,json} from '../_shared/http.ts';
Deno.serve(async request=>{
  if(request.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
  try{
    const input=await body(request);
    if(typeof input.signedPayload!=='string')return json({error:'INVALID_PAYLOAD'},400);
    // Appleの証明書チェーンを検証してから、現在の契約をServer APIで再取得する。
    const notification=await verifyAppleNotification(input.signedPayload);
    if(notification.transaction){
      const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
      const result=await client.rpc('score_apply_apple_subscription',{p_value:notification.transaction});
      if(result.error)return json({error:'SAVE_FAILED'},503);
    }
    return json({received:true});
  }catch(error){
    console.error('score_apple_notification_failed', error instanceof AppleBillingError ? error.code : 'runtime');
    return json({error:'VERIFICATION_FAILED'},error instanceof AppleBillingError&&error.status===400?400:503);
  }
});
