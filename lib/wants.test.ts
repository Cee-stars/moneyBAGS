import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isUnlocked,
  remainingText,
  unlockAtMs,
  waitingTotalMinor,
  sortWants,
  daysSince,
  DEFAULT_WAIT_HOURS,
  type Want,
} from "./wants.ts";

const at = (iso: string) => new Date(iso);
const base = "2026-12-29T10:00:00.000Z";

const want = (over: Partial<Want> = {}): Want => ({
  id: "w1",
  name: "ヘッドホン",
  amountMinor: 42000,
  currency: "JPY",
  reasonFor: "",
  reasonAgainst: "",
  capturedAt: base,
  waitHours: DEFAULT_WAIT_HOURS,
  outcome: "waiting",
  decidedAt: null,
  ...over,
});

test("既定は24時間後に解禁（25時間の遅延が効いたという研究に合わせた）", () => {
  const w = want();
  assert.equal(unlockAtMs(w), at("2026-12-30T10:00:00.000Z").getTime());
  assert.equal(isUnlocked(w, at("2026-12-29T23:59:00Z")), false);
  assert.equal(isUnlocked(w, at("2026-12-30T10:00:00Z")), true);
});

test("理由は空でも成立する（書けない日に記録を失わせないため）", () => {
  const w = want({ reasonFor: "", reasonAgainst: "" });
  assert.equal(w.reasonFor, "");
  assert.equal(isUnlocked(w, at("2026-12-30T11:00:00Z")), true);
});

test("残り時間は秒まで出さない", () => {
  const w = want();
  // 捕まえた直後はちょうど24時間なので「日」で出る。近づくと時間になる。
  assert.equal(remainingText(w, at("2026-12-29T10:00:00Z")), "あと1日");
  assert.equal(remainingText(w, at("2026-12-29T11:00:00Z")), "あと23時間");
  assert.equal(remainingText(w, at("2026-12-30T09:30:00Z")), "あと1時間");
  assert.equal(remainingText(w, at("2026-12-30T10:00:01Z")), "決められます");
  // 1週間待ちは「日」で出す
  assert.equal(
    remainingText(want({ waitHours: 168 }), at("2026-12-29T11:00:00Z")),
    "あと7日",
  );
});

test("保留中の合計（買ったもの・やめたものは入れない）", () => {
  const list = [
    want({ id: "a", amountMinor: 1000 }),
    want({ id: "b", amountMinor: 2000 }),
    want({ id: "c", amountMinor: 9999, outcome: "bought", decidedAt: base }),
    want({ id: "d", amountMinor: 8888, outcome: "letgo", decidedAt: base }),
  ];
  assert.equal(waitingTotalMinor(list), 3000);
  assert.equal(waitingTotalMinor([]), 0);
});

test("並び順は「いま動かせる順」（新しい順ではない）", () => {
  const now = at("2026-12-30T12:00:00Z");
  const list = [
    // まだ待っている（解禁が遠い）
    want({ id: "far", capturedAt: "2026-12-30T11:00:00Z", waitHours: 168 }),
    // 決着済み
    want({ id: "done", outcome: "bought", decidedAt: "2026-12-30T09:00:00Z" }),
    // もう決められる
    want({ id: "ready", capturedAt: "2026-12-29T09:00:00Z" }),
    // まだ待っている（解禁が近い）
    want({ id: "near", capturedAt: "2026-12-30T01:00:00Z" }),
  ];
  assert.deepEqual(
    sortWants(list, now).map((w) => w.id),
    ["ready", "near", "far", "done"],
  );
});

test("捕まえてからの日数", () => {
  assert.equal(daysSince(base, at("2026-12-29T23:00:00Z")), 0);
  assert.equal(daysSince(base, at("2026-12-30T11:00:00Z")), 1);
  assert.equal(daysSince(base, at("2027-01-28T11:00:00Z")), 30);
});
