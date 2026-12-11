/** Scores how much of the target line the recognizer understood, 0-100. */

/** Words needed (the accent itself is judged in accent.ts). */
export const WORDS_PASS = 60;

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Two words count as the same if they are close enough (recognizers often mangle slang). */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (longest <= 3) return false;
  return 1 - editDistance(a, b) / longest >= 0.7;
}

export function score(target: string, heard: string): number {
  const t = words(target);
  const h = words(heard);
  if (!t.length || !h.length) return 0;
  // Longest common subsequence with fuzzy word matching.
  const dp: number[][] = Array.from({ length: t.length + 1 }, () => new Array(h.length + 1).fill(0));
  for (let i = 1; i <= t.length; i++) {
    for (let j = 1; j <= h.length; j++) {
      dp[i][j] = sameWord(t[i - 1], h[j - 1])
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const matched = dp[t.length][h.length];
  // Penalise rambling: extra words beyond the line count against you a little.
  const extra = Math.max(0, h.length - t.length);
  const raw = matched / t.length - extra * 0.02;
  return Math.max(0, Math.min(100, Math.round(raw * 100)));
}
