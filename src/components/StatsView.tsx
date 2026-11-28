import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Volume2,
} from 'lucide-react';
import {
  CEFR_LEVELS,
  GRAMMAR_DIFFICULTIES,
  GrammarChallengeAttempt,
  GrammarProgressData,
  StudyTimeData,
  TestResultRecord,
  VocabWord,
} from '../types';
import { DIFFICULTY_META } from '../data/starterChallengeTests';
import { speakEnglish } from '../utils/speech';
import {
  buildSyncBundle,
  downloadJsonFile,
  formatDurationTk,
  toLocalDateKey,
} from '../utils/storage';

interface StatsViewProps {
  words: VocabWord[];
  history: TestResultRecord[];
  studyTime: StudyTimeData;
  grammarProgress: GrammarProgressData;
  challengeAttempts: GrammarChallengeAttempt[];
  onGoToGames: () => void;
  onGoToGrammar?: () => void;
}

const MONTH_NAMES_TK = [
  'Ýan',
  'Few',
  'Mar',
  'Apr',
  'Maý',
  'Iýu',
  'Iýl',
  'Awg',
  'Sen',
  'Okt',
  'Noý',
  'Dek',
];

const WEEKDAY_LABELS_TK = ['Du', '', 'Ça', '', 'An', '', 'Ýe'];

function formatReadableDateTk(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${d} ${MONTH_NAMES_TK[m - 1] ?? ''} ${y}`;
}

interface DayCell {
  dateKey: string;
  dateObj: Date;
  wordsCount: number;
  testsCount: number;
  studyMinutes: number;
  totalActivity: number;
  isFuture: boolean;
}

export const StatsView: React.FC<StatsViewProps> = ({
  words,
  history,
  studyTime,
  grammarProgress,
  challengeAttempts,
  onGoToGames,
  onGoToGrammar,
}) => {
  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [listView, setListView] = useState<'unknown' | 'known'>('unknown');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [hoveredCell, setHoveredCell] = useState<DayCell | null>(null);
  const [copiedDayJson, setCopiedDayJson] = useState(false);

  const knownWords = words.filter((w) => w.status === 'known');
  const unknownWords = words.filter((w) => w.status === 'unknown');
  const totalAttempts = words.reduce(
    (sum, w) => sum + w.correctCount + w.wrongCount,
    0
  );
  const totalCorrect = words.reduce((sum, w) => sum + w.correctCount, 0);
  const accuracy =
    totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const knownPct =
    words.length > 0 ? Math.round((knownWords.length / words.length) * 100) : 0;

  const todayStudySeconds = studyTime.dailySeconds[todayKey] ?? 0;

  // CEFR breakdown
  const cefrStats = useMemo(() => {
    return CEFR_LEVELS.map((lvl) => {
      const list = words.filter((w) => w.level === lvl);
      const known = list.filter((w) => w.status === 'known').length;
      return { level: lvl, total: list.length, known };
    });
  }, [words]);

  // Grammar Difficulty & TOEFL 5.0+ Readiness Stats
  const grammarDifficultyStats = useMemo(() => {
    const latestByUnitDiff = new Map<string, GrammarChallengeAttempt>();
    for (const att of [...challengeAttempts].sort((a, b) => a.timestamp - b.timestamp)) {
      latestByUnitDiff.set(`${att.unitId}::${att.difficulty}`, att);
    }

    const perDifficulty = GRAMMAR_DIFFICULTIES.map((diff) => {
      const list = challengeAttempts.filter((a) => a.difficulty === diff);
      const avgPct = list.length
        ? Math.round(list.reduce((s, a) => s + a.percentage, 0) / list.length)
        : 0;
      const bestAttempt = list.reduce<GrammarChallengeAttempt | null>(
        (best, cur) => (!best || cur.percentage > best.percentage ? cur : best),
        null
      );
      const latestAttempt = list.length
        ? [...list].sort((a, b) => b.timestamp - a.timestamp)[0]
        : null;
      return {
        difficulty: diff,
        meta: DIFFICULTY_META[diff],
        attemptsCount: list.length,
        avgPct,
        bestAttempt,
        latestAttempt,
      };
    });

    const pendingRetakes = Array.from(latestByUnitDiff.values()).filter((a) => a.needsRetake);
    const bestOverallBand = challengeAttempts.reduce(
      (max, a) => Math.max(max, a.toeflBand),
      0
    );
    const recentAvgBand = challengeAttempts.length
      ? Math.round(
          (challengeAttempts
            .slice(0, 5)
            .reduce((s, a) => s + a.toeflBand, 0) /
            Math.min(5, challengeAttempts.length)) *
            2
        ) / 2
      : 0;

    return {
      perDifficulty,
      pendingRetakes,
      bestOverallBand,
      recentAvgBand,
      hasReachedToefl5: bestOverallBand >= 5.0 && pendingRetakes.length === 0,
    };
  }, [challengeAttempts]);

  // Group words and tests by local YYYY-MM-DD date
  const { wordsByDay, testsByDay, activeDaysSorted } = useMemo(() => {
    const wMap = new Map<string, VocabWord[]>();
    for (const w of words) {
      const key = toLocalDateKey(w.createdAt);
      const list = wMap.get(key) ?? [];
      list.push(w);
      wMap.set(key, list);
    }

    const tMap = new Map<string, TestResultRecord[]>();
    for (const rec of history) {
      const key = toLocalDateKey(rec.timestamp);
      const list = tMap.get(key) ?? [];
      list.push(rec);
      tMap.set(key, list);
    }

    const allKeys = new Set<string>([
      ...wMap.keys(),
      ...tMap.keys(),
      ...Object.keys(studyTime.dailySeconds),
    ]);
    const sorted = Array.from(allKeys).sort((a, b) => (a < b ? 1 : -1));

    return { wordsByDay: wMap, testsByDay: tMap, activeDaysSorted: sorted };
  }, [words, history, studyTime.dailySeconds]);

  // Build 26-week GitHub-style contribution grid ending on Sunday of current week
  const { weeks, monthLabels, currentStreak, todayAddedCount } = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeekMon0 = (todayStart.getDay() + 6) % 7;

    const startMonday = new Date(todayStart);
    startMonday.setDate(todayStart.getDate() - dayOfWeekMon0 - 25 * 7);

    const weekCols: DayCell[][] = [];
    const mLabels: Array<{ colIndex: number; label: string }> = [];
    let lastMonth = -1;

    for (let w = 0; w < 26; w++) {
      const col: DayCell[] = [];
      for (let r = 0; r < 7; r++) {
        const d = new Date(startMonday);
        d.setDate(startMonday.getDate() + w * 7 + r);
        const key = toLocalDateKey(d);
        const isFuture = d.getTime() > todayStart.getTime();
        const wCount = isFuture ? 0 : (wordsByDay.get(key)?.length ?? 0);
        const tCount = isFuture ? 0 : (testsByDay.get(key)?.length ?? 0);
        const studyMins = isFuture
          ? 0
          : Math.round((studyTime.dailySeconds[key] ?? 0) / 60);

        if (r === 0 && d.getMonth() !== lastMonth) {
          mLabels.push({
            colIndex: w,
            label: MONTH_NAMES_TK[d.getMonth()] ?? '',
          });
          lastMonth = d.getMonth();
        }

        col.push({
          dateKey: key,
          dateObj: d,
          wordsCount: wCount,
          testsCount: tCount,
          studyMinutes: studyMins,
          totalActivity: wCount + tCount + (studyMins >= 5 ? 1 : 0),
          isFuture,
        });
      }
      weekCols.push(col);
    }

    let streak = 0;
    const cursor = new Date(todayStart);
    const todayActivity =
      (wordsByDay.get(todayKey)?.length ?? 0) +
      (testsByDay.get(todayKey)?.length ?? 0) +
      ((studyTime.dailySeconds[todayKey] ?? 0) >= 60 ? 1 : 0);
    if (todayActivity === 0) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      const k = toLocalDateKey(cursor);
      const act =
        (wordsByDay.get(k)?.length ?? 0) +
        (testsByDay.get(k)?.length ?? 0) +
        ((studyTime.dailySeconds[k] ?? 0) >= 60 ? 1 : 0);
      if (act > 0) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    return {
      weeks: weekCols,
      monthLabels: mLabels,
      currentStreak: streak,
      todayAddedCount: wordsByDay.get(todayKey)?.length ?? 0,
    };
  }, [wordsByDay, testsByDay, studyTime.dailySeconds, todayKey]);

  const getCellLevelClass = (cell: DayCell, isSelected: boolean): string => {
    if (cell.isFuture) {
      return 'bg-transparent border-transparent cursor-default';
    }
    const ring = isSelected
      ? 'ring-2 ring-sky-500 ring-offset-1 ring-offset-white dark:ring-offset-[#131924]'
      : '';

    if (cell.totalActivity === 0) {
      return `bg-slate-100 border-slate-200/80 dark:bg-[#0B0F17] dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 ${ring}`;
    }
    if (cell.totalActivity <= 2) {
      return `bg-emerald-200 border-emerald-300/70 dark:bg-emerald-950 dark:border-emerald-800/80 hover:border-emerald-500 ${ring}`;
    }
    if (cell.totalActivity <= 4) {
      return `bg-emerald-400 border-emerald-500/50 dark:bg-emerald-800 dark:border-emerald-700 hover:border-emerald-400 ${ring}`;
    }
    if (cell.totalActivity <= 7) {
      return `bg-emerald-500 border-emerald-600/50 dark:bg-emerald-600 dark:border-emerald-500 hover:border-emerald-300 ${ring}`;
    }
    return `bg-emerald-600 border-emerald-700 dark:bg-emerald-400 dark:border-emerald-300 hover:border-emerald-200 ${ring}`;
  };

  const selectedDayWords = wordsByDay.get(selectedDateKey) ?? [];
  const selectedDayTests = testsByDay.get(selectedDateKey) ?? [];
  const selectedDaySeconds = studyTime.dailySeconds[selectedDateKey] ?? 0;

  const handleCopyDayJson = async () => {
    if (!selectedDayWords.length) return;
    const bundle = buildSyncBundle({ type: 'words', words: selectedDayWords });
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedDayJson(true);
      setTimeout(() => setCopiedDayJson(false), 2000);
    } catch {
      downloadJsonFile(bundle, `dilci-${selectedDateKey}.json`);
    }
  };

  const handleDownloadDayJson = () => {
    if (!selectedDayWords.length) return;
    const bundle = buildSyncBundle({ type: 'words', words: selectedDayWords });
    downloadJsonFile(bundle, `dilci-${selectedDateKey}.json`);
  };

  const visibleList = listView === 'unknown' ? unknownWords : knownWords;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Statistika we Ösüş
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Näçe sözi bilýändigiňizi, gündelik okuw wagtyňyzy, CEFR derejelerini we goşulan sözleriňizi yzarlaň.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToGames}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer whitespace-nowrap"
        >
          Bilimiňi test et
        </button>
      </div>

      {/* 5-card KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bilýän sözlerim
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {knownWords.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Jemi sözleriň {knownPct}%-i
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bilmeýän sözlerim
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {unknownWords.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Gaýtalamaly we öwrenmeli
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Şu gün goşulan
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {todayAddedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Jemi: {words.length} söz
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-sky-500" />
            <span>Okuw wagty</span>
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatDurationTk(todayStudySeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Jemi: {formatDurationTk(studyTime.totalSeconds)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924] col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Test takyklygy · Dereje
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
            {accuracy}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {history.length} test · CEFR {grammarProgress.estimatedLevel}
          </p>
        </div>
      </div>

      {/* CEFR Level Distribution Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            CEFR derejeleri boýunça söz baýlygy (A1–C2)
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Bilýän / Jemi
          </span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {cefrStats.map((item) => (
            <div
              key={item.level}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B0F17]/70"
            >
              <p className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                {item.level}
              </p>
              <p className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                {item.known} / {item.total}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Grammar Difficulty Stats & TOEFL 5.0+ Retake Notification */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-emerald-500 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Grammatika Derejeleri we TOEFL 5.0+ Statistikasy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Beginner → Advanced dereje synaglary boýunça ballar, TOEFL baha (1.0–6.0) we täzeden geçmek bildirişleri
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-[#0B0F17]">
              Iň ýokary TOEFL:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {grammarDifficultyStats.bestOverallBand > 0
                  ? `${grammarDifficultyStats.bestOverallBand.toFixed(1)} / 6.0`
                  : '—'}
              </strong>
            </span>
            {onGoToGrammar && (
              <button
                type="button"
                onClick={onGoToGrammar}
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-sans font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
              >
                Dereje synaglaryna geç
              </button>
            )}
          </div>
        </div>

        {/* Explicit TOEFL 5.0+ Notification Banner */}
        {challengeAttempts.length === 0 ? (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs sm:text-sm text-sky-900 dark:text-sky-200">
            TOEFL 5.0+ taýýarlygyňyzy ölçemek üçin «Grammatika → Dereje Testleri (Beginner → Advanced)» bölüminden synag tabşyryň. Netijäňize görä synagy täzeden geçmelidigi ýa-da ýokdugy şu ýerde awtomatik görkeziler.
          </div>
        ) : grammarDifficultyStats.pendingRetakes.length > 0 ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Bildiriş: TOEFL 5.0+ maksady üçin {grammarDifficultyStats.pendingRetakes.length} sany synagy täzeden geçmeli!
                </p>
                <p className="text-xs opacity-90">
                  Gaýtadan tabşyrmaly derejeler:{' '}
                  {grammarDifficultyStats.pendingRetakes
                    .map((a) => `${a.unitRange} · ${a.difficulty} (${a.percentage}%)`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {grammarDifficultyStats.hasReachedToefl5
                  ? 'Bildiriş: TOEFL 5.0+ maksadyňyza laýyk netije gazandyňyz — täzeden geçmek hökman däl!'
                  : 'Bildiriş: Tabşyran synaglaryňyzdan geçdiňiz (täzeden geçmek hökman däl).'}
              </p>
              {!grammarDifficultyStats.hasReachedToefl5 && (
                <p className="text-xs mt-0.5 opacity-90">
                  TOEFL 5.0+ balyny tassyklamak üçin Upper-Intermediate ýa-da Advanced dereje synaglaryny tabşyryp görüň.
                </p>
              )}
            </div>
          </div>
        )}

        {/* 6 Difficulty Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {grammarDifficultyStats.perDifficulty.map((row) => {
            const hasAttempts = row.attemptsCount > 0;
            const latestNeedsRetake = row.latestAttempt?.needsRetake ?? false;
            return (
              <div
                key={row.difficulty}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-slate-800 dark:bg-[#0B0F17]/70"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {row.difficulty}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      CEFR {row.meta.cefr} · Geçiş çägi: {row.meta.passThresholdPct}%
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      !hasAttempts
                        ? 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        : latestNeedsRetake
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {!hasAttempts
                      ? 'Tabşyrylmady'
                      : latestNeedsRetake
                      ? 'Täzeden geçmeli'
                      : 'Geçdi'}
                  </span>
                </div>

                {hasAttempts && row.bestAttempt ? (
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Synaglar
                      </span>
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {row.attemptsCount}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Iň gowy / Orta
                      </span>
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {row.bestAttempt.percentage}% / {row.avgPct}%
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        TOEFL Band
                      </span>
                      <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                        {row.bestAttempt.toeflBand.toFixed(1)}
                      </strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    Bu derejede heniz tabşyrylan synag ýok.
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Recent Challenge Attempts List */}
        {challengeAttempts.length > 0 && (
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              Soňky dereje synag netijeleri
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {challengeAttempts.slice(0, 8).map((att) => (
                <div
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#131924]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {att.testTitle}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 font-mono">
                      {att.unitRange} · {att.difficulty} ·{' '}
                      {new Date(att.timestamp).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                    <span className="text-slate-800 dark:text-slate-200 font-semibold">
                      {att.scorePoints}/{att.maxPoints} bal ({att.percentage}%)
                    </span>
                    <span className="text-sky-600 dark:text-sky-400 font-semibold">
                      TOEFL {att.toeflBand.toFixed(1)}
                    </span>
                    <span
                      className={`font-sans font-semibold ${
                        att.needsRetake
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {att.needsRetake ? 'Täzeden geçmeli' : 'Geçdi'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* GitHub-Style Daily Contribution Heatmap + Daily Words & JSON Export */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Günlük işjeňlik kalendary (Soňky 6 aý)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Islendik güne basyp şol gün goşulan sözleri, okuw wagtyny görüň we JSON-yny alyň
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono tabular-nums">
              Yzygiderlilik: <strong>{currentStreak} gün</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Az</span>
              <span className="h-3 w-3 rounded-[3px] border border-slate-200/80 bg-slate-100 dark:border-slate-800 dark:bg-[#0B0F17]" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-200 dark:bg-emerald-950" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-400 dark:bg-emerald-800" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-500 dark:bg-emerald-600" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-600 dark:bg-emerald-400" />
              <span className="text-slate-400">Köp</span>
            </div>
          </div>
        </div>

        {/* Heatmap Grid */}
        <div className="overflow-x-auto pb-1">
          <div className="inline-block min-w-full">
            <div className="flex items-center pl-8 mb-1.5 text-[11px] text-slate-500 dark:text-slate-400 relative h-4">
              {monthLabels.map((m) => (
                <span
                  key={`${m.label}-${m.colIndex}`}
                  style={{ left: `${32 + m.colIndex * 18}px` }}
                  className="absolute whitespace-nowrap"
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex items-start gap-2">
              <div className="grid grid-rows-7 gap-1 text-[10px] text-slate-400 pr-1 pt-0.5 select-none">
                {WEEKDAY_LABELS_TK.map((label, idx) => (
                  <span
                    key={idx}
                    className="h-3.5 leading-[14px] text-right w-5 block"
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div className="flex gap-1">
                {weeks.map((col, wIdx) => (
                  <div key={wIdx} className="grid grid-rows-7 gap-1">
                    {col.map((cell) => {
                      const isSelected = cell.dateKey === selectedDateKey;
                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={cell.isFuture}
                          onMouseEnter={() =>
                            !cell.isFuture && setHoveredCell(cell)
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                          onClick={() =>
                            !cell.isFuture && setSelectedDateKey(cell.dateKey)
                          }
                          aria-label={`${cell.dateKey}: ${cell.wordsCount} söz, ${cell.testsCount} test, ${cell.studyMinutes} min`}
                          className={`h-3.5 w-3.5 rounded-[3px] border transition-transform cursor-pointer ${getCellLevelClass(
                            cell,
                            isSelected
                          )}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live Hover Info Line */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          <div>
            {hoveredCell ? (
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {formatReadableDateTk(hoveredCell.dateKey)} ({hoveredCell.dateKey}):{' '}
                <strong className="font-mono tabular-nums">
                  {hoveredCell.wordsCount} söz goşuldy
                </strong>{' '}
                ·{' '}
                <strong className="font-mono tabular-nums">
                  {hoveredCell.testsCount} test
                </strong>{' '}
                ·{' '}
                <strong className="font-mono tabular-nums">
                  {hoveredCell.studyMinutes} min okuw
                </strong>
              </span>
            ) : (
              <span>
                Öýjükleriň üstüne eltiň ýa-da saýlamak üçin basyň.
              </span>
            )}
          </div>

          {activeDaysSorted.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span>Işjeň günler:</span>
              {activeDaysSorted.slice(0, 5).map((dk) => (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setSelectedDateKey(dk)}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                    selectedDateKey === dk
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:bg-[#1A2232]'
                  }`}
                >
                  {dk === todayKey ? 'Şu gün' : dk}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected Day Words & Daily JSON Export */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 mb-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-emerald-500 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selectedDateKey === todayKey
                    ? `Şu gün goşulan sözler (${selectedDateKey})`
                    : `${formatReadableDateTk(selectedDateKey)} güni goşulan sözler`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {selectedDayWords.length} söz · {selectedDayTests.length} test · Okuw wagty: {formatDurationTk(selectedDaySeconds)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedDayWords.length === 0}
                onClick={() => void handleCopyDayJson()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232]"
              >
                {copiedDayJson ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedDayJson
                    ? 'Şu günüň JSON-y göçürildi'
                    : 'Şu günüň JSON-yny göçür'}
                </span>
              </button>

              <button
                type="button"
                disabled={selectedDayWords.length === 0}
                onClick={handleDownloadDayJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.json ýükle</span>
              </button>
            </div>
          </div>

          {selectedDayWords.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
              Bu günde söz goşulmadyk. Sözlük bölüminden täze söz goşsaňyz ýa-da kalendardan işjeň güni saýlasaňyz, şol günüň sözleri we JSON-y şu ýerde çykar.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {selectedDayWords.map((w) => (
                <div
                  key={w.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#131924]"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {w.word}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                        {w.transcription}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {w.turkmenTranslation}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {w.level}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        w.status === 'known'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {w.status === 'known' ? 'Bilýän' : 'Bilmeýän'}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(w.word, { rate: 0.9 })}
                      aria-label={`${w.word} diňle`}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mastery Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex items-center justify-between text-xs font-medium mb-2">
          <span className="text-slate-700 dark:text-slate-300">
            Özleşdirme derejesi
          </span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {knownWords.length} bilýän / {unknownWords.length} bilmeýän
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-500/20">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${knownPct}%` }}
          />
        </div>
      </div>

      {/* Unknown & Known Words Table + Test History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {listView === 'unknown'
                ? 'Bilmeýän sözlerimiň sanawy'
                : 'Bilýän sözlerimiň sanawy'}
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
              <button
                type="button"
                onClick={() => setListView('unknown')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  listView === 'unknown'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Bilmeýän ({unknownWords.length})
              </button>
              <button
                type="button"
                onClick={() => setListView('known')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  listView === 'known'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Bilýän ({knownWords.length})
              </button>
            </div>
          </div>

          {visibleList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {listView === 'unknown'
                ? 'Häzirlikçe bilmeýän sözüňiz ýok!'
                : 'Heniz bilýän söz hökmünde bellenen söz ýok.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Iňlis sözi</th>
                    <th className="px-3 py-3 font-medium">Dereje</th>
                    <th className="px-4 py-3 font-medium">Türkmençe manysy</th>
                    <th className="px-4 py-3 font-medium text-right">Dogry / Ýalňyş</th>
                    <th className="px-4 py-3 font-medium text-right">Ses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {visibleList.map((w) => (
                    <tr
                      key={w.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1A2232]/40"
                    >
                      <td className="px-5 py-3">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {w.word}
                        </span>
                        <span className="block font-mono text-xs text-slate-500 dark:text-slate-400">
                          {w.transcription}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-sky-700 dark:text-sky-300">
                        {w.level}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {w.turkmenTranslation}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {w.correctCount} / {w.wrongCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => speakEnglish(w.word, { rate: 0.9 })}
                          aria-label={`${w.word} sözüni diňle`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Test History */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Soňky test netijeleri
            </h2>
          </div>
          {history.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Heniz hiç hili oýun ýa-da test tabşyrylmady.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-[420px] overflow-y-auto">
              {history.slice(0, 12).map((rec) => {
                const pct = Math.round(
                  (rec.correctCount / Math.max(1, rec.totalQuestions)) * 100
                );
                return (
                  <div key={rec.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rec.gameType}
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {rec.correctCount}/{rec.totalQuestions} ({pct}%)
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(rec.timestamp).toLocaleString()}
                    </p>
                    {rec.demotedWords.length > 0 && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        Bilmeýänlere gaýdyp goşulan: {rec.demotedWords.join(', ')}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
