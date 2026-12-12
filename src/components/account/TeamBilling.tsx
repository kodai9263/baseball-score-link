"use client";
import {useEffect,useRef,useState} from 'react';
import type {TeamRole} from '@/lib/cloud-book';
import {supabase} from '@/lib/supabase';
import {billingError,confirmTeamPurchases,isNativeBilling,nativeBilling,prepareTeamPurchase,type TeamPlan} from '@/lib/team-plan';
export function TeamBilling({teamId,teamName,role,plan,onChanged}:{teamId:string;teamName:string;role:TeamRole;plan:TeamPlan|null;onChanged:()=>void}) {
  const [price,setPrice]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');const working=useRef(false);
  const native=isNativeBilling();
  useEffect(()=>{if(!native||role!=='admin')return;let live=true;
    nativeBilling.product().then(p=>{if(live)setPrice(p.displayPrice);}).catch(()=>{if(live)setPrice('');});
    const reconcile=async(ids:string[])=>{
      if(!live||working.current||!supabase)return;working.current=true;setBusy(true);
      try{const result=await confirmTeamPurchases(supabase,teamId,ids);if(live&&ids.length){setError('');setMessage(result);onChanged();}}
      catch(e){if(live)setError(billingError(e));}finally{working.current=false;if(live)setBusy(false);}
    };
    const listener=nativeBilling.addListener('transactionAvailable',value=>{void reconcile([value.transactionId]);});
    nativeBilling.pending().then(value=>reconcile(value.transactionIds)).catch(()=>{});
    return()=>{live=false;void listener.then(handle=>handle.remove());};
  },[teamId,role,native,onChanged]);
  const run=async(restore:boolean)=>{
    if(working.current||!supabase)return;working.current=true;setBusy(true);setMessage('');setError('');
    try{
      if(restore){
        let result;
        try{result=await nativeBilling.restore();}catch{setError('Appleから購入情報を取得できませんでした。Appleアカウントの確認を完了して、もう一度復元してください。現在のチームプランの利用状態は変わりません。');return;}
        setMessage(await confirmTeamPurchases(supabase,teamId,result.transactionIds));
      }
      else{const token=await prepareTeamPurchase(supabase,teamId);const result=await nativeBilling.purchase({appAccountToken:token});
        if(result.status==='cancelled'){setMessage('購入をキャンセルしました。');return;}
        if(result.status==='pending'){setMessage('Apple側の購入承認待ちです。完了すると自動で反映します。');return;}
        if(!result.transactionId)throw new Error('verification_unavailable');
        setMessage(await confirmTeamPurchases(supabase,teamId,[result.transactionId]));
      }
      onChanged();
    }catch(e){setError(billingError(e));}finally{working.current=false;setBusy(false);}
  };
  const end=plan?.status==='grace_period'?plan.graceUntil:plan?.expiresAt;
  return <section data-account-panel className="mx-auto mb-4 max-w-[1280px] rounded-card border border-line bg-surface p-4">
    <h2 className="font-bold">チームプラン {!plan?'確認中…':plan.active?'利用中':plan.enforced?'未契約・期限切れ':'販売準備中'}</h2>
    <p className="mt-2 text-sm">管理者1人の契約で「{teamName}」の参加者全員が共有・共同入力できます。</p>
    {end?<p className="mt-1 text-sm">{plan?.status==='grace_period'?'お支払いの確認猶予':'利用期限'}：{new Date(end).toLocaleDateString('ja-JP')}</p>:null}
    {plan?.enforced&&!plan.active?<p role="status" className="mt-2 text-sm">今までの記録の閲覧・バックアップは引き続き使えます。新しい共有記録の保存にはチームプランが必要です。</p>:null}
    {role==='admin'?<>
      <p className="mt-2 text-sm">月額{price||'500円（税込）'}・自動更新。1契約につき1チームです。購入はスコアのログインアカウントと選択中のチームに紐付きます。購入を始めた管理者がこのチームの課金担当になります。担当の変更が必要な場合はサポートへご連絡ください。</p>
      {native?<div className="mt-3 flex flex-wrap gap-3">
        {!plan?.active?<button disabled={busy||!price||!plan?.enforced} className="min-h-11 rounded-control bg-primary px-4 text-white disabled:opacity-50" onClick={()=>void run(false)}>{busy?'確認中…':price?`${price}／月でこのチームを共有`:'購入の準備中'}</button>:null}
        <button disabled={busy} className="min-h-11 underline" onClick={()=>void run(true)}>購入を復元</button>
        <button disabled={busy} className="min-h-11 underline" onClick={()=>void nativeBilling.manage().catch(()=>setError('契約管理を開けませんでした。iPhoneの設定からサブスクリプションを確認してください。'))}>契約を管理・解約</button>
      </div>:<p className="mt-3 text-sm">購入・復元はiPhoneアプリから行えます。契約後は同じチームをWeb版でも使えます。</p>}
      <p className="mt-3 text-xs text-muted">お支払いはAppleアカウントに請求されます。解約しない限り毎月自動更新されます。解約後も利用期限までは使えます。端末内の記録・成績・紙スコアは無料です。</p>
      <div className="mt-2 flex flex-wrap gap-4 text-sm"><a className="min-h-11 content-center underline" href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noreferrer">利用規約</a><a className="min-h-11 content-center underline" href="/privacy/">プライバシーポリシー</a></div>
    </>:!plan?.active?<p className="mt-2 text-sm">チーム管理者が購入すると利用できます。参加者の個別購入は不要です。</p>:null}
    {message?<p role="status" className="mt-3 text-sm">{message}</p>:null}{error?<p role="alert" className="mt-3 text-action">{error}</p>:null}
  </section>;
}
