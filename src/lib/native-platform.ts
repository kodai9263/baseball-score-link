import { Capacitor, registerPlugin } from "@capacitor/core";

export const isIOSBuild = process.env.NEXT_PUBLIC_APP_TARGET === "ios";
export const localStorageLabel = isIOSBuild ? "このiPhoneのアプリ内" : "このブラウザ";

interface ScoreDevicePlugin {
  exportBackup(options: { content: string; filename: string }): Promise<{ saved: boolean }>;
}

const ScoreDevice = registerPlugin<ScoreDevicePlugin>("ScoreDevice");

/** 保存先の選択を取り消した場合は、復元前バックアップの完了にしない。 */
export async function exportNativeBackup(content: string, filename: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) throw new Error("iPhoneアプリで開いてください。");
  const result = await ScoreDevice.exportBackup({ content, filename });
  return result.saved;
}
