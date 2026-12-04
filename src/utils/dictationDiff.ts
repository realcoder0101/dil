export type DiffTokenKind = 'correct' | 'wrong' | 'missing' | 'extra';

export interface DictationDiffToken {
  kind: DiffTokenKind;
  expected?: string;
  actual?: string;
}

export interface DictationGradeResult {
  scorePct: number;
  gradeLetter: 'A' | 'B' | 'C' | 'D' | 'F';
  exactCount: number;
  wrongCount: number;
  missingCount: number;
  extraCount: number;
  totalExpected: number;
  tokens: DictationDiffToken[];
}

function normalizeTokenForMatch(word: string): string {
  return word
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

function splitWordsRaw(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Word-level Longest Common Subsequence (LCS) alignment between expected text and user's typed text.
 * Pairs adjacent missing+extra pairs into explicit 'wrong' spelling mismatches (actual -> expected).
 */
export function computeDictationDiff(
  expectedText: string,
  actualText: string
): DictationGradeResult {
  const expWords = splitWordsRaw(expectedText);
  const actWords = splitWordsRaw(actualText);
  const n = expWords.length;
  const m = actWords.length;

  const expNorm = expWords.map(normalizeTokenForMatch);
  const actNorm = actWords.map(normalizeTokenForMatch);

  // DP matrix for LCS
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0)
  );

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (expNorm[i] && expNorm[i] === actNorm[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Backtrack raw ops
  const rawOps: DictationDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (expNorm[i] && expNorm[i] === actNorm[j]) {
      rawOps.push({
        kind: 'correct',
        expected: expWords[i],
        actual: actWords[j],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ kind: 'missing', expected: expWords[i] });
      i++;
    } else {
      rawOps.push({ kind: 'extra', actual: actWords[j] });
      j++;
    }
  }
  while (i < n) {
    rawOps.push({ kind: 'missing', expected: expWords[i++] });
  }
  while (j < m) {
    rawOps.push({ kind: 'extra', actual: actWords[j++] });
  }

  // Merge adjacent missing + extra runs into 'wrong' (misspelling substitutions) 1-to-1
  const tokens: DictationDiffToken[] = [];
  let idx = 0;
  while (idx < rawOps.length) {
    if (rawOps[idx].kind === 'correct') {
      tokens.push(rawOps[idx]);
      idx++;
      continue;
    }

    const missingRun: string[] = [];
    const extraRun: string[] = [];
    while (idx < rawOps.length && rawOps[idx].kind !== 'correct') {
      if (rawOps[idx].kind === 'missing' && rawOps[idx].expected) {
        missingRun.push(rawOps[idx].expected!);
      } else if (rawOps[idx].kind === 'extra' && rawOps[idx].actual) {
        extraRun.push(rawOps[idx].actual!);
      }
      idx++;
    }

    const pairs = Math.min(missingRun.length, extraRun.length);
    for (let k = 0; k < pairs; k++) {
      tokens.push({
        kind: 'wrong',
        expected: missingRun[k],
        actual: extraRun[k],
      });
    }
    for (let k = pairs; k < missingRun.length; k++) {
      tokens.push({ kind: 'missing', expected: missingRun[k] });
    }
    for (let k = pairs; k < extraRun.length; k++) {
      tokens.push({ kind: 'extra', actual: extraRun[k] });
    }
  }

  const exactCount = tokens.filter((t) => t.kind === 'correct').length;
  const wrongCount = tokens.filter((t) => t.kind === 'wrong').length;
  const missingCount = tokens.filter((t) => t.kind === 'missing').length;
  const extraCount = tokens.filter((t) => t.kind === 'extra').length;
  const totalExpected = expWords.length;

  const penaltyAdjusted = Math.max(0, exactCount - Math.floor(extraCount * 0.5));
  const scorePct =
    totalExpected > 0
      ? Math.max(0, Math.min(100, Math.round((penaltyAdjusted / totalExpected) * 100)))
      : 0;

  let gradeLetter: 'A' | 'B' | 'C' | 'D' | 'F' = 'F';
  if (scorePct >= 90) gradeLetter = 'A';
  else if (scorePct >= 80) gradeLetter = 'B';
  else if (scorePct >= 70) gradeLetter = 'C';
  else if (scorePct >= 55) gradeLetter = 'D';

  return {
    scorePct,
    gradeLetter,
    exactCount,
    wrongCount,
    missingCount,
    extraCount,
    totalExpected,
    tokens,
  };
}

export function splitIntoDictationChunks(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const sentenceMatches = cleaned.match(/[^.!?]+(?:[.!?]+["']?|$)/g) ?? [cleaned];
  const chunks: string[] = [];
  for (const s of sentenceMatches) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    // If a sentence is long (> 16 words), split gently on commas/semicolons for comfortable dictation pacing
    const words = trimmed.split(/\s+/);
    if (words.length > 16 && /[,;:]/.test(trimmed)) {
      const subParts = trimmed
        .split(/(?<=[,;:])\s+/)
        .map((p) => p.trim())
        .filter(Boolean);
      chunks.push(...subParts);
    } else {
      chunks.push(trimmed);
    }
  }
  return chunks.length > 0 ? chunks : [cleaned];
}
