import { test } from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

/*
  version 2 の端末（いま本人が使っている状態）に記録を入れてから、
  新しいアプリ（version 3）で開いて、記録が残っているかを確かめる。
*/
test("version 2 の記録は version 3 に上げても残る", async () => {
  // --- 古いアプリの形で作る ---
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("moneybags", 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      const t = db.createObjectStore("txn", { keyPath: "id" });
      t.createIndex("byDate", "date");
      db.createObjectStore("settings", { keyPath: "key" });
      db.createObjectStore("image", { keyPath: "id" });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(["txn", "settings"], "readwrite");
      tx.objectStore("txn").put({
        id: "old-1", date: "2026-12-28", amountMinor: 1280, currency: "JPY",
        categoryId: "eatout", memo: "", createdAt: "x", updatedAt: "x",
      });
      tx.objectStore("settings").put({ key: "budgetMinor", value: 90000 });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });

  // --- 新しいアプリで開く ---
  const { getAllTxns, getSetting, getAllWants } = await import(
    "./db.ts"
  );
  const txns = await getAllTxns();
  assert.equal(txns.length, 1, "古い記録が消えている");
  assert.equal(txns[0].amountMinor, 1280);
  assert.equal(await getSetting("budgetMinor", null), 90000, "予算が消えている");
  assert.deepEqual(await getAllWants(), [], "新しいストアが使える");
});
