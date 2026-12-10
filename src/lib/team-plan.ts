import type { SupabaseClient } from '@supabase/supabase-js';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
export type TeamPlan={enforced:boolean;active:boolean;status:string;expiresAt:string|null;graceUntil:string|null};
export const canWriteTeam=(plan:TeamPlan|null)=>!!plan&&(!plan.enforced||plan.active);
export async function loadTeamPlan(client:SupabaseClient,teamId:string):Promise<TeamPlan> {
  const {data,error}=await client.rpc('score_team_plan',{p_team:teamId});
  if(error)throw error;
  if(!data||typeof data.enforced!=='boolean'||typeof data.active!=='boolean'||typeof data.status!=='string')throw new Error('INVALID_PLAN');
  return data as TeamPlan;
}
export interface BillingPlugin {
  product():Promise<{id:string;displayPrice:string;name:string}>;
  purchase(options:{appAccountToken:string}):Promise<{status:'purchased'|'pending'|'cancelled';transactionId?:string}>;
  restore():Promise<{transactionIds:string[]}>;
  pending():Promise<{transactionIds:string[]}>;
  finish(options:{transactionId:string}):Promise<void>;
  manage():Promise<void>;
  addListener(event:'transactionAvailable',listener:(value:{transactionId:string})=>void):Promise<PluginListenerHandle>;
}
export const nativeBilling=registerPlugin<BillingPlugin>('ScoreBilling');
export const isNativeBilling=()=>Capacitor.getPlatform()==='ios';
export function billingError(error:unknown):string {
  const message=error instanceof Error?error.message:'';
  if(message==='account_mismatch')return 'この購入は別のスコアアカウント・チームに紐付いています。購入時のアカウントとチームを選んで復元してください。';
  if(message==='not_configured')return 'チームプランの販売準備中です。今は購入できません。';
  return '購入の確認を完了できませんでした。決済済みの場合は追加購入せず「購入を復元」をお試しください。';
}
async function invoke(client:SupabaseClient,body:Record<string,string>):Promise<Record<string,unknown>> {
  const {data,error}=await client.functions.invoke('score-apple-verify',{body});
  if(error){
    const response=error.context;
    if(response instanceof Response){try{const value=await response.json();if(typeof value.error==='string')throw new Error(value.error);}catch(e){if(e instanceof Error&&['account_mismatch','not_configured'].includes(e.message))throw e;}}
    throw new Error('verification_unavailable');
  }
  if(!data||data.error)throw new Error(String(data?.error??'verification_unavailable'));
  return data;
}
export async function prepareTeamPurchase(client:SupabaseClient,teamId:string) {
  const result=await invoke(client,{action:'prepare',teamId});
  if(typeof result.appAccountToken!=='string')throw new Error('verification_unavailable');
  return result.appAccountToken;
}
export async function confirmTeamPurchase(client:SupabaseClient,teamId:string,transactionId:string,plugin:Pick<BillingPlugin,'finish'>=nativeBilling) {
  const result=await invoke(client,{action:'verify',teamId,transactionId});
  if(result.verified!==true)throw new Error('verification_unavailable');
  await plugin.finish({transactionId});
}
