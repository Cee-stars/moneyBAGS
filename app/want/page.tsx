"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { deleteWant, getAllWants, isAvailable, newId, putWant } from "@/lib/db";
import { formatAmount, money, parseAmount } from "@/lib/money";
import {
  DEFAULT_WAIT_HOURS,
  daysSince,
  isUnlocked,
  remainingText,
  sortWants,
  waitingTotalMinor,
  type Want,
} from "@/lib/wants";

/*
  「ほしい」を捕まえる画面。

  買うのを止める画面ではない。**ほしい気持ちの行き先を変える**画面。
  捕まえた瞬間に確実な結果（解禁時刻）が返るようにしてある。

  点数・連続記録・「◯円節約できました」は置かない。採点になるので。
*/
export default function WantPage() {
  const [wants, setWants] = useState<Want[] | null>(null);
  const [name, setName] = useState("");
  const [amountText, setAmountText] = useState("");
  const [showReasons, setShowReasons] = useState(false);
  const [reasonFor, setReasonFor] = useState("");
  const [reasonAgainst, setReasonAgainst] = useState("");
  const [justCaught, setJustCaught] = useState<Want | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();

  useEffect(() => {
    if (!isAvailable()) {
      setError("この端末では保存できません。");
      return;
    }
    getAllWants()
      .then(setWants)
      .catch(() => setError("読み込めませんでした。"));
  }, []);

  const parsed = parseAmount(amountText);
  const ready = parsed !== null && parsed.amountMinor > 0;

  const capture = async () => {
    if (!ready) return;
    const w: Want = {
      id: newId(),
      name: name.trim(),
      amountMinor: parsed.amountMinor,
      currency: "JPY",
      reasonFor: reasonFor.trim(),
      reasonAgainst: reasonAgainst.trim(),
      capturedAt: new Date().toISOString(),
      waitHours: DEFAULT_WAIT_HOURS,
      outcome: "waiting",
      decidedAt: null,
    };
    try {
      await putWant(w);
      setWants((list) => [...(list ?? []), w]);
      setJustCaught(w);
      setName("");
      setAmountText("");
      setReasonFor("");
      setReasonAgainst("");
      setShowReasons(false);
      setError(null);
    } catch {
      setError("保存できませんでした。もう一度試してください。");
    }
  };

  const decide = async (w: Want, outcome: "bought" | "letgo") => {
    const next: Want = { ...w, outcome, decidedAt: new Date().toISOString() };
    try {
      await putWant(next);
      setWants((list) => (list ?? []).map((x) => (x.id === w.id ? next : x)));
      setJustCaught(null);
    } catch {
      setError("保存できませんでした。");
    }
  };

  const undecide = async (w: Want) => {
    const next: Want = { ...w, outcome: "waiting", decidedAt: null };
    try {
      await putWant(next);
      setWants((list) => (list ?? []).map((x) => (x.id === w.id ? next : x)));
    } catch {
      setError("保存できませんでした。");
    }
  };

  const remove = async (w: Want) => {
    try {
      await deleteWant(w.id);
      setWants((list) => (list ?? []).filter((x) => x.id !== w.id));
    } catch {
      setError("消せませんでした。");
    }
  };

  const sorted = wants === null ? [] : sortWants(wants, now);
  const waitingCount = (wants ?? []).filter((w) => w.outcome === "waiting").length;

  return (
    <main className="wrap">
      <header className="between">
        <h1 className="h1">ほしい</h1>
        <Link href="/" className="link">
          ホームへ
        </Link>
      </header>

      {error !== null && (
        <section className="card attention" aria-live="polite">
          <p style={{ fontSize: "var(--fs-body)", lineHeight: "var(--lh-body)" }}>{error}</p>
        </section>
      )}

      {/* 捕まえる。入れる手間を増やさない。名前も理由も任意。 */}
      <section className="card">
        <h2 className="h2">いま ほしいもの</h2>
        <p className="sub" style={{ marginBottom: 10 }}>
          買う前に、ここに入れてください。24時間後に決められます。
        </p>

        <div className="stack">
          <input
            type="text"
            className="field"
            placeholder="なに（わからなければ空でもいい）"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="ほしいもの"
          />
          <input
            type="text"
            inputMode="numeric"
            className="field"
            placeholder="いくら"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-label="金額"
          />
        </div>

        {!showReasons ? (
          <button
            type="button"
            className="btn"
            style={{ marginTop: 8 }}
            onClick={() => setShowReasons(true)}
          >
            理由を書く（書かなくてもいい）
          </button>
        ) : (
          <div className="stack" style={{ marginTop: 8 }}>
            <label className="sub" htmlFor="rf">
              買う理由
            </label>
            <textarea
              id="rf"
              className="field"
              style={{ minHeight: 72, padding: 10, lineHeight: "var(--lh-body)" }}
              value={reasonFor}
              onChange={(e) => setReasonFor(e.target.value)}
            />
            <label className="sub" htmlFor="ra">
              買わない理由
            </label>
            <textarea
              id="ra"
              className="field"
              style={{ minHeight: 72, padding: 10, lineHeight: "var(--lh-body)" }}
              value={reasonAgainst}
              onChange={(e) => setReasonAgainst(e.target.value)}
            />
            <p className="note">
              両方書くと効きやすい、という研究があります。でも書けない日は空のままでいいです。
            </p>
          </div>
        )}

        <button
          type="button"
          className="btn primary"
          style={{ marginTop: 10 }}
          disabled={!ready}
          onClick={capture}
        >
          {ready ? `${formatAmount(parsed)}を捕まえる` : "金額を入れてください"}
        </button>
      </section>

      {/* 捕まえた直後の手応え。褒めない。事実だけを、すぐ返す。 */}
      {justCaught !== null && (
        <section className="card" aria-live="polite">
          <p style={{ fontSize: "var(--fs-read)", lineHeight: "var(--lh-body)" }}>
            捕まえました。
            <br />
            <b>
              {justCaught.name !== "" ? `${justCaught.name}・` : ""}
              {formatAmount(money(justCaught.amountMinor))}
            </b>
            <br />
            {new Date(
              new Date(justCaught.capturedAt).getTime() + justCaught.waitHours * 3600000,
            ).toLocaleString("ja-JP", {
              month: "numeric",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}{" "}
            に決められます。
          </p>
        </section>
      )}

      {wants !== null && waitingCount > 0 && (
        <section className="card">
          <p className="sub">いま待っているもの</p>
          <p className="money">{formatAmount(money(waitingTotalMinor(wants)))}</p>
          <p className="note divider">
            {waitingCount}件。これは「我慢した額」ではありません。まだ決めていない額です。
          </p>
        </section>
      )}

      {wants === null && error === null && (
        <section className="card">
          <p className="sub">読み込んでいます…</p>
        </section>
      )}

      {wants !== null && wants.length === 0 && (
        <section className="card">
          <p style={{ fontSize: "var(--fs-body)", lineHeight: "var(--lh-body)" }}>
            まだ何もありません。
            <br />
            ほしくなったら、買う前にここに入れてみてください。
          </p>
        </section>
      )}

      {sorted.map((w) => {
        const unlocked = w.outcome === "waiting" && isUnlocked(w, now);
        return (
          <section className={unlocked ? "card attention" : "card"} key={w.id}>
            <div className="between" style={{ marginBottom: 6 }}>
              <span style={{ fontSize: "var(--fs-item)", fontWeight: 700 }}>
                {w.name !== "" ? w.name : "（名前なし）"}
              </span>
              <span style={{ fontSize: "var(--fs-item)", fontWeight: 700 }}>
                {formatAmount(money(w.amountMinor))}
              </span>
            </div>

            <p className="sub">
              {w.outcome === "waiting"
                ? remainingText(w, now)
                : w.outcome === "bought"
                  ? `買った（捕まえてから${daysSince(w.capturedAt, now)}日）`
                  : `やめた（捕まえてから${daysSince(w.capturedAt, now)}日）`}
            </p>

            {(w.reasonFor !== "" || w.reasonAgainst !== "") && (
              <div className="stack" style={{ marginTop: 10 }}>
                {w.reasonFor !== "" && (
                  <div
                    style={{
                      background: "var(--bg)",
                      borderRadius: 8,
                      padding: "9px 11px",
                      fontSize: "var(--fs-note)",
                      lineHeight: 1.7,
                    }}
                  >
                    <b>買う理由　</b>
                    {w.reasonFor}
                  </div>
                )}
                {w.reasonAgainst !== "" && (
                  <div
                    style={{
                      background: "var(--bg)",
                      borderRadius: 8,
                      padding: "9px 11px",
                      fontSize: "var(--fs-note)",
                      lineHeight: 1.7,
                    }}
                  >
                    <b>買わない理由　</b>
                    {w.reasonAgainst}
                  </div>
                )}
              </div>
            )}

            <div className="row divider">
              {w.outcome === "waiting" ? (
                unlocked ? (
                  <>
                    <button
                      type="button"
                      className="btn small"
                      style={{ flex: "1 1 0" }}
                      onClick={() => decide(w, "bought")}
                    >
                      買った
                    </button>
                    <button
                      type="button"
                      className="btn small"
                      style={{ flex: "1 1 0" }}
                      onClick={() => decide(w, "letgo")}
                    >
                      やめた
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn small" onClick={() => remove(w)}>
                    消す
                  </button>
                )
              ) : (
                <>
                  <button type="button" className="btn small" onClick={() => undecide(w)}>
                    戻す
                  </button>
                  <button type="button" className="btn small" onClick={() => remove(w)}>
                    消す
                  </button>
                </>
              )}
            </div>
          </section>
        );
      })}
    </main>
  );
}
