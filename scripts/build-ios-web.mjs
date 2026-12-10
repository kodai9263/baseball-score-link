import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const config = JSON.parse(readFileSync(new URL("../capacitor.config.json", import.meta.url), "utf8"));
if (config.server?.url || config.server?.cleartext || config.server?.allowNavigation?.length) {
  throw new Error("配布用iOSアプリは同梱した画面のみを使います。外部URL・平文通信・任意遷移の設定を外してください。");
}
const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], {
  stdio: "inherit",
  env: { ...process.env, BUILD_TARGET: "ios", NEXT_PUBLIC_APP_TARGET: "ios" },
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
if (!existsSync("out/index.html")) throw new Error("iOSに同梱する画面が生成されていません。");
console.log("iOSに同梱する画面をout/に生成しました。cap sync iosで反映してください。");
