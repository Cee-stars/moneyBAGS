import { test } from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { putTxn, getAllTxns, getSetting, setSetting, type Txn } from "./db.ts";

const txn = (id: string, amountMinor: number): Txn => ({
  id,
  date: "2026-12-29",
  amountMinor,
  currency: "JPY",
  categoryId: null,
  memo: "",
  createdAt: "2026-12-29T00:00:00Z",
  updatedAt: "2026-12-29T00:00:00Z",
});

/*
  一番大事なテスト。

  IndexedDB は要求が通った時点で onsuccess を出すが、そのあとトランザクションが
  中断すると中身は入らない。onsuccess で「成功」を返すと、画面は「記録しました」と
  言いながら保存されていない、が起きる。記録画面は await putTxn のあとで
  下書き（唯一の復旧コピー）を消すので、そうなると金額はどこにも残らない。

  注意: 「保存して、すぐ読んだら入っていた」では**この性質を検査できない**。
  古い実装でも通ってしまう（実際に試して確認した）。だから順番そのものを測る。
*/
test("保存は、確定（commit）より先に成功を返さない", async () => {
  const order: string[] = [];
  const original = IDBDatabase.prototype.transaction;

  IDBDatabase.prototype.transaction = function (
    this: IDBDatabase,
    ...args: Parameters<IDBDatabase["transaction"]>
  ) {
    const tx = original.apply(this, args);
    if (args[1] === "readwrite") tx.addEventListener("complete", () => order.push("確定"));
    return tx;
  } as IDBDatabase["transaction"];

  try {
    await putTxn(txn("order-check", 1280));
    order.push("成功を返した");
  } finally {
    IDBDatabase.prototype.transaction = original;
  }

  // 古い実装では ["成功を返した", "確定"] になる
  assert.deepEqual(order, ["確定", "成功を返した"]);
});

test("設定の保存も確定を待つ", async () => {
  const order: string[] = [];
  const original = IDBDatabase.prototype.transaction;

  IDBDatabase.prototype.transaction = function (
    this: IDBDatabase,
    ...args: Parameters<IDBDatabase["transaction"]>
  ) {
    const tx = original.apply(this, args);
    if (args[1] === "readwrite") tx.addEventListener("complete", () => order.push("確定"));
    return tx;
  } as IDBDatabase["transaction"];

  try {
    await setSetting("budgetMinor", 90000);
    order.push("成功を返した");
  } finally {
    IDBDatabase.prototype.transaction = original;
  }

  assert.deepEqual(order, ["確定", "成功を返した"]);
  assert.equal(await getSetting("budgetMinor", null), 90000);
});

test("保存したものが読み戻せる", async () => {
  await putTxn(txn("a", 450));
  await putTxn(txn("b", 3200));
  const rows = await getAllTxns();
  const ids = rows.map((r) => r.id);
  assert.ok(ids.includes("a") && ids.includes("b"));
});

test("同じidは上書きになる（重複しない）", async () => {
  await putTxn(txn("a", 9999));
  const rows = await getAllTxns();
  assert.equal(rows.filter((r) => r.id === "a").length, 1);
  assert.equal(rows.find((r) => r.id === "a")?.amountMinor, 9999);
});
