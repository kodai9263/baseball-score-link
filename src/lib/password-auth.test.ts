import {describe,it,expect,vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import {signInWithPassword} from './password-auth';
describe('通常のパスワード認証',()=>{
  it('認証サービスへ渡し、パスワードの空白を変更しない',async()=>{
    const signIn=vi.fn().mockResolvedValue({data:{session:{user:{id:'test'}}},error:null});
    await signInWithPassword({signInWithPassword:signIn} as unknown as SupabaseClient['auth'],' review@example.test ',' test-only ');
    expect(signIn).toHaveBeenCalledWith({email:'review@example.test',password:' test-only '});
  });
  it.each([{data:{session:null},error:null},{data:{session:null},error:{message:'private server detail'}}])('失敗やセッションなしを成功にしない',async response=>{
    const signIn=vi.fn().mockResolvedValue(response);
    await expect(signInWithPassword({signInWithPassword:signIn} as unknown as SupabaseClient['auth'],'review@example.test','test-only')).rejects.toThrow('メールアドレスまたはパスワードを確認');
  });
  it('通信例外に含まれる認証情報を露出しない',async()=>{
    const signIn=vi.fn().mockRejectedValue(new Error('private request information'));
    await expect(signInWithPassword({signInWithPassword:signIn} as unknown as SupabaseClient['auth'],'review@example.test','test-only')).rejects.not.toThrow('private');
  });
  it('空欄の認証情報を送信しない',async()=>{
    const signIn=vi.fn();
    await expect(signInWithPassword({signInWithPassword:signIn} as unknown as SupabaseClient['auth'],' ','')).rejects.toThrow();
    expect(signIn).not.toHaveBeenCalled();
  });
});
