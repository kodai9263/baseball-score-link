import {describe,it,expect,vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import {canWriteTeam,confirmTeamPurchase,confirmTeamPurchases,loadTeamPlan} from './team-plan';
const base={enforced:true,active:false,status:'expired',expiresAt:null,graceUntil:null};
describe('チーム課金の画面境界',()=>{
  it('未確認・期限切れは編集不可、契約中だけ編集可',()=>{expect(canWriteTeam(null)).toBe(false);expect(canWriteTeam(base)).toBe(false);expect(canWriteTeam({...base,active:true})).toBe(true);expect(canWriteTeam({...base,enforced:false})).toBe(true);});
  it('サーバーが返すプランの形式を確認する',async()=>{const rpc=vi.fn().mockResolvedValue({data:{active:'true'},error:null});await expect(loadTeamPlan({rpc} as unknown as SupabaseClient,'a')).rejects.toThrow('INVALID_PLAN');expect(rpc).toHaveBeenCalledWith('score_team_plan',{p_team:'a'});});
  it('サーバー検証が失敗した購入を完了しない',async()=>{const finish=vi.fn();const invoke=vi.fn().mockResolvedValue({data:null,error:new Error('offline')});await expect(confirmTeamPurchase({functions:{invoke}} as unknown as SupabaseClient,'team','123',{finish})).rejects.toThrow();expect(finish).not.toHaveBeenCalled();});
  it('確認済み応答を受けた後だけAppleの取引を完了する',async()=>{const finish=vi.fn().mockResolvedValue(undefined);const invoke=vi.fn().mockResolvedValue({data:{verified:true},error:null});await confirmTeamPurchase({functions:{invoke}} as unknown as SupabaseClient,'team','123',{finish});expect(invoke).toHaveBeenCalledWith('score-apple-verify',{body:{action:'verify',teamId:'team',transactionId:'123'}});expect(finish).toHaveBeenCalledWith({transactionId:'123'});});
  it('サーバー確認後の端末同期失敗は購入失敗として扱わない',async()=>{
    const finish=vi.fn().mockRejectedValue(new Error('native failed'));
    const invoke=vi.fn().mockResolvedValue({data:{verified:true},error:null});
    await expect(confirmTeamPurchases({functions:{invoke}} as unknown as SupabaseClient,'team',['123'],{finish})).resolves.toBe('購入情報を確認しました。端末側の同期は次回起動時に再試行します。');
  });
  it('復元した取引を重複確認せず、成功の案内を返す',async()=>{
    const finish=vi.fn().mockResolvedValue(undefined);const invoke=vi.fn().mockResolvedValue({data:{verified:true},error:null});
    await expect(confirmTeamPurchases({functions:{invoke}} as unknown as SupabaseClient,'team',['123','123'],{finish})).resolves.toBe('購入情報を確認しました。');
    expect(invoke).toHaveBeenCalledTimes(1);expect(finish).toHaveBeenCalledTimes(1);
  });
  it('購入検証が失敗した場合は復元成功としない',async()=>{
    const finish=vi.fn();const invoke=vi.fn().mockResolvedValue({data:null,error:new Error('offline')});
    await expect(confirmTeamPurchases({functions:{invoke}} as unknown as SupabaseClient,'team',['123'],{finish})).rejects.toThrow();
    expect(finish).not.toHaveBeenCalled();
  });
});
