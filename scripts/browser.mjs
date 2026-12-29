/*
  ブラウザの起動をここに集約する。

  この環境には Chromium が先に入っている（PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers）。
  ただし playwright のバージョンが変わると、探しに行くビルド番号がずれて
  「Executable doesn't exist」で落ちる。`npx playwright install` はしない方針なので、
  入っている実行ファイルを直接指す。
*/
import { chromium } from "playwright";
import { existsSync } from "node:fs";

const PREINSTALLED = [
  "/opt/pw-browsers/chromium_headless_shell",
  "/opt/pw-browsers/chromium",
];

export function launchChromium(options = {}) {
  const found = PREINSTALLED.find((p) => existsSync(p));
  return chromium.launch(found ? { executablePath: found, ...options } : options);
}
