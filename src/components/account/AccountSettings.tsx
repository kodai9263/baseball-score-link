"use client";
import {useState} from 'react';
import {supabase} from '@/lib/supabase';
import {isNativeBilling,nativeBilling} from '@/lib/team-plan';
type DeletionPreview={sharedIdentity:boolean;teams:{id:string;name:string;revision:number;deleteTeam:boolean;needsTransfer:boolean}[]};
export function AccountSettings({onDeleted}:{onDeleted:()=>void}) {
  const [preview,setPreview]=useState<DeletionPreview|null>(null);const [confirm,setConfirm]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const review=async()=>{if(!supabase||busy)return;setBusy(true);setError('');setPreview(null);setConfirm('');
    const {data,error}=await supabase.rpc('score_deletion_preview');setBusy(false);
    if(error||!data){setError('削除対象を確認できませんでした。ログインし直してからお試しください。');return;}setPreview(data as DeletionPreview);
  };
  const remove=async()=>{if(!supabase||!preview||busy||confirm!=='削除する')return;setBusy(true);setError('');
    const {data,error}=await supabase.rpc('score_delete_account',{p_confirmation:'スコアのアカウントを削除',p_preview:preview});
    if(error||data?.deleted!==true){setBusy(false);setError(error?.message.includes('TRANSFER_REQUIRED')?'先に、表示されたチームの別の参加者を管理者に変更してください。':error?.message.includes('DELETION_PLAN_CHANGED')?'記録または参加者が変わりました。「削除対象を確認」から確認し直してください。':'削除を完了できませんでした。再ログインして削除対象を確認し直してください。');return;}
    // サーバー側でセッションが消えていても、ローカルの認証状態を破棄する。
    await supabase.auth.signOut({scope:'local'});onDeleted();
  };
  return <details data-account-panel className="rounded-card border border-line bg-surface p-4"><summary className="cursor-pointer font-bold">アカウント設定・削除</summary>
    <div className="mt-3 space-y-3 text-sm">
      <div className="flex flex-wrap gap-4"><a className="min-h-11 content-center underline" href="/privacy/">プライバシーポリシー</a><a className="min-h-11 content-center underline" href="/support/">使い方・お問い合わせ</a></div>
      <p>スコアの登録を削除すると、すべてのチームから退出し、表示名と招待先メールを削除します。自分だけのチームは試合・選手記録ごと削除します。他の参加者がいるチームの共有記録はチームに残ります。</p>
      <p>端末内の記録と書き出したバックアップは残ります。必要な共有記録は、先に「データのバックアップ・復元」から保存してください。</p>
      <p className="font-bold">削除してもAppleの定期購入は自動解約されません。先に契約を確認してください。契約中でもアカウントは削除できます。</p>
      {isNativeBilling()?<button className="min-h-11 underline" onClick={()=>void nativeBilling.manage().catch(()=>setError('iPhoneの設定 → Apple Account → サブスクリプションから確認してください。'))}>Appleの契約を確認・解約</button>:<a className="inline-block min-h-11 content-center underline" href="https://apps.apple.com/account/subscriptions" target="_blank" rel="noreferrer">Appleの契約を確認・解約</a>}
      <button disabled={busy} className="block min-h-11 rounded-control border border-action px-4 text-action disabled:opacity-50" onClick={()=>void review()}>削除対象を確認</button>
      {preview?<div className="space-y-3 rounded-control border border-action p-3">
        <h3 className="font-bold">削除すると元に戻せません</h3>
        <ul className="list-disc space-y-2 pl-5">{preview.teams.map(team=><li key={team.id}>{team.name}：{team.deleteTeam?'チーム・試合・選手記録を削除':team.needsTransfer?'先に別の参加者への管理者引継ぎが必要':'このチームから退出（共有記録は保持）'}</li>)}</ul>
        <p>{preview.sharedIdentity?'配車など他サービスでも使っている共通ログイン情報は、そのサービスのために保持します。配車のアカウントとデータは削除しません。':'スコアの登録と共通ログイン情報を削除します。'}</p>
        <p>購入履歴は返金対応・不正利用防止のため保持し、スコアのユーザーIDとの紐付けを外します。</p>
        {preview.teams.some(team=>team.needsTransfer)?<p role="status">上の「チームへの招待・権限管理」で他の参加者を管理者に変更してから、削除対象を確認し直してください。</p>:<><label className="block">確認のため「削除する」と入力<input value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy} autoComplete="off" className="mt-1 block min-h-11 w-full rounded-control border border-line px-3"/></label><button disabled={busy||confirm!=='削除する'} className="min-h-11 rounded-control bg-action px-4 text-white disabled:opacity-50" onClick={()=>void remove()}>{busy?'削除しています…':'スコアのアカウントを削除する'}</button></>}
        <button disabled={busy} onClick={()=>{setPreview(null);setConfirm('');}} className="ml-3 min-h-11 underline">やめる</button>
      </div>:null}
      {error?<p role="alert" className="text-action">{error}</p>:null}
    </div>
  </details>;
}
