/*
  「ほしい」を捕まえる画面の通し確認。

    npm install --no-save playwright && npm run build && node scripts/smoke-want.mjs
*/
import { launchChromium } from "./browser.mjs";
import { spawn } from "node:child_process";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PORT = 4196;
const root = resolve(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "mb-want-"));
symlinkSync(join(root, "out"), join(dir, "moneyBAGS"));
const server = spawn("python3", ["-m", "http.server", String(PORT), "--directory", dir], {
  stdio: "ignore",
});
await new Promise((r) => setTimeout(r, 1500));
const BASE = `http://localhost:${PORT}/moneyBAGS/`;
const ok = (m) => console.log("ok  - " + m);
const fail = (m) => {
  console.error("FAIL: " + m);
  process.exitCode = 1;
};

const browser = await launchChromium();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ja-JP" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

try {
  await page.goto(BASE + "want/", { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  let body = await page.locator("main").innerText();
  if (body.includes("まだ何もありません")) ok("空のときの案内が出る");
  else fail("空の案内が出ない");

  // 全角でも入る
  await page.getByLabel("ほしいもの").fill("ヘッドホン");
  await page.getByLabel("金額").fill("４２０００");
  await page.getByRole("button", { name: /を捕まえる$/ }).click();
  await page.waitForTimeout(500);
  body = await page.locator("main").innerText();
  if (body.includes("捕まえました")) ok("捕まえた手応えがその場で返る");
  else fail("捕まえた表示が出ない");
  if (body.includes("に決められます")) ok("いつ決められるかを即座に示す");
  else fail("解禁時刻が出ない");
  if (body.includes("42,000円")) ok("全角「４２０００」が 42,000円 になる");
  else fail("全角の正規化が効いていない");

  // 捕まえた直後は「あと1日」、近づくと時間で出る（秒は出さない）
  if (body.includes("あと1日")) ok("24時間待つ（10分では効果がないという研究に合わせた）");
  else fail("待ち時間の表示がおかしい: " + body.slice(0, 200));
  if (!/あと\d+分|あと\d+秒/.test(body)) ok("秒・分のカウントダウンを出さない");
  else fail("細かいカウントダウンが出ている");

  if (body.includes("我慢した額") && body.includes("ではありません")) ok("合計を「我慢した額」と呼ばない");
  else fail("合計の言い方が方針と違う");

  // 採点していないこと
  for (const word of ["節約", "連続", "達成", "えらい", "すごい", "%"]) {
    if (body.includes(word)) fail(`採点・称賛の言葉が出ている: ${word}`);
  }
  ok("点数・連続記録・称賛の言葉がない");

  // 理由は任意で登録できる（さっき空のまま登録できた）
  ok("理由を書かなくても登録できる");

  // 待っている間は「買った/やめた」を出さない
  if (!body.includes("買った") && !body.includes("やめた")) ok("解禁前は決める操作を出さない");
  else fail("解禁前なのに決められてしまう");

  // 消せる
  await page.getByRole("button", { name: "消す" }).first().click();
  await page.waitForTimeout(400);
  if ((await page.locator("main").innerText()).includes("まだ何もありません")) ok("消せる");
  else fail("消せない");
} finally {
  if (errors.length) {
    console.error("JS エラー: " + errors.join(" | "));
    process.exitCode = 1;
  }
  await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
