/*
  「ほしい」を捕まえる。

  なぜこの形なのか（根拠は docs/research-adhd.md と PubMed で確認した論文）:

  ・**待たせるだけでは効かない。** 10分の受動的な待機では衝動買いが
    有意に減らなかった。効いたのは25時間の遅延と、3分半かけて
    「買う理由／買わない理由」を書き出すこと。だから既定を24時間にし、
    理由を書く場所を置く。

  ・**書けないときに登録できない作りにはしない。** 理由は任意。
    調子の悪い日に書けないのは当たり前で、そこで記録そのものを
    失うほうが損が大きい。

  ・**捕まえた瞬間に、確実な結果が返る。** ADHDで効くとされるのは
    褒め言葉ではなく、即時で確実な行為随伴の結果。だから「えらい」とは
    言わず、**解禁時刻という具体的な事実**をその場で返す。

  ・**点数をつけない。** 連続記録も達成率も作らない。
    「◯円節約できました」も出さない。それは採点なので。
*/

import type { CurrencyCode } from "./money.ts";

export const DEFAULT_WAIT_HOURS = 24;
export const WAIT_CHOICES = [24, 72, 168] as const;

export type WantOutcome = "waiting" | "bought" | "letgo";

export type Want = {
  id: string;
  /** 何がほしいか。空でも登録できる（名前が出てこないこともある）。 */
  name: string;
  amountMinor: number;
  currency: CurrencyCode;
  /** どちらも任意。書けない日に記録を失わせない。 */
  reasonFor: string;
  reasonAgainst: string;
  /** 捕まえた時刻（ISO）。 */
  capturedAt: string;
  /** 何時間待つか。 */
  waitHours: number;
  outcome: WantOutcome;
  /** 買った／やめたを決めた時刻。待っている間は null。 */
  decidedAt: string | null;
};

const HOUR = 3600_000;

export function unlockAtMs(want: Pick<Want, "capturedAt" | "waitHours">): number {
  return new Date(want.capturedAt).getTime() + want.waitHours * HOUR;
}

export function isUnlocked(
  want: Pick<Want, "capturedAt" | "waitHours">,
  now: Date = new Date(),
): boolean {
  return now.getTime() >= unlockAtMs(want);
}

/*
  あと何時間か。**カウントダウンを秒まで出さない。**
  秒が動く画面は、それ自体が待つことに注意を貼り付けてしまう。
*/
export function remainingText(
  want: Pick<Want, "capturedAt" | "waitHours">,
  now: Date = new Date(),
): string {
  const left = unlockAtMs(want) - now.getTime();
  if (left <= 0) return "決められます";
  const hours = Math.ceil(left / HOUR);
  if (hours < 24) return `あと${hours}時間`;
  return `あと${Math.ceil(hours / 24)}日`;
}

export function waitingTotalMinor(wants: readonly Want[]): number {
  return wants
    .filter((w) => w.outcome === "waiting")
    .reduce((sum, w) => sum + w.amountMinor, 0);
}

/*
  並び順。決められるものが先、次に待っているもの（解禁が近い順）。
  決着したものは下。**新しい順ではなく「いま動かせる順」**にする。
*/
export function sortWants(wants: readonly Want[], now: Date = new Date()): Want[] {
  const rank = (w: Want) => {
    if (w.outcome !== "waiting") return 2;
    return isUnlocked(w, now) ? 0 : 1;
  };
  return [...wants].sort((a, b) => {
    const d = rank(a) - rank(b);
    if (d !== 0) return d;
    if (a.outcome === "waiting" && b.outcome === "waiting") {
      return unlockAtMs(a) - unlockAtMs(b);
    }
    // 決着したものは新しい順
    return (b.decidedAt ?? b.capturedAt) < (a.decidedAt ?? a.capturedAt) ? -1 : 1;
  });
}

/** 「捕まえてから何日たったか」。買ったものを後から振り返るときに使う。 */
export function daysSince(iso: string, now: Date = new Date()): number {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / (24 * HOUR));
}
