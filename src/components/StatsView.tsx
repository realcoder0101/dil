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
  Play,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { DIFFICULTY_META } from '../data/starterChallengeTests';
import { getWordMeaning } from '../i18n/offlineGlosses';
import {
  formatDuration,
  formatReadableDate,
  getMonthNames,
  getT,
  getWeekdayLabels,
} from '../i18n/translations';
import {
  AppLanguage,
  CEFR_LEVELS,
  GRAMMAR_DIFFICULTIES,
  GrammarChallengeAttempt,
  GrammarProgressData,
  StudyTimeData,
  TestResultRecord,
  TopicStatRecord,
  VocabWord,
} from '../types';
import { speakEnglish } from '../utils/speech';
import {
  buildSyncBundle,
  downloadJsonFile,
  toLocalDateKey,
} from '../utils/storage';

interface StatsViewProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  words: VocabWord[];
  history: TestResultRecord[];
  studyTime: StudyTimeData;
  grammarProgress: GrammarProgressData;
  challengeAttempts: GrammarChallengeAttempt[];
  topicStats: Record<string, TopicStatRecord>;
  onGoToGames: () => void;
  onGoToGrammar?: () => void;
  onGoToTasks?: () => void;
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
  lang,
  meaningLang,
  words,
  history,
  studyTime,
  grammarProgress,
  challengeAttempts,
  topicStats,
  onGoToGames,
  onGoToGrammar,
  onGoToTasks,
}) => {
  const effectiveMeaningLang = meaningLang ?? lang;
  const t = getT(lang);
  const monthNames = useMemo(() => getMonthNames(lang), [lang]);
  const weekdayLabels = useMemo(() => getWeekdayLabels(lang), [lang]);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [listView, setListView] = useState<'unknown' | 'known'>('unknown');
  const [tableSearch, setTableSearch] = useState('');
  const [daySearch, setDaySearch] = useState('');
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

  const cefrStats = useMemo(() => {
    return CEFR_LEVELS.map((lvl) => {
      const list = words.filter((w) => w.level === lvl);
      const known = list.filter((w) => w.status === 'known').length;
      return { level: lvl, total: list.length, known };
    });
  }, [words]);

  const sortedTopicStats = useMemo(() => {
    return Object.values(topicStats).sort((a, b) => {
      const pctA = a.totalCount > 0 ? a.correctCount / a.totalCount : 1;
      const pctB = b.totalCount > 0 ? b.correctCount / b.totalCount : 1;
      return pctA - pctB;
    });
  }, [topicStats]);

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

    return {
      perDifficulty,
      pendingRetakes,
      bestOverallBand,
      hasReachedToefl5: bestOverallBand >= 5.0 && pendingRetakes.length === 0,
    };
  }, [challengeAttempts]);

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
            label: monthNames[d.getMonth()] ?? '',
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
  }, [wordsByDay, testsByDay, studyTime.dailySeconds, todayKey, monthNames]);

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
  const filteredDayWords = useMemo(() => {
    const q = daySearch.trim().toLowerCase();
    if (!q) return selectedDayWords;
    return selectedDayWords.filter(
      (w) =>
        w.word.toLowerCase().includes(q) ||
        getWordMeaning(w, effectiveMeaningLang).toLowerCase().includes(q) ||
        w.turkmenTranslation.toLowerCase().includes(q)
    );
  }, [selectedDayWords, daySearch, effectiveMeaningLang]);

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

  const visibleList = useMemo(() => {
    const base = listView === 'unknown' ? unknownWords : knownWords;
    const q = tableSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (w) =>
        w.word.toLowerCase().includes(q) ||
        getWordMeaning(w, effectiveMeaningLang).toLowerCase().includes(q) ||
        w.turkmenTranslation.toLowerCase().includes(q)
    );
  }, [listView, unknownWords, knownWords, tableSearch, effectiveMeaningLang]);

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.stats.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.stats.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToGames}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer whitespace-nowrap"
        >
          {t.stats.testKnowledgeBtn}
        </button>
      </div>

      {/* 5-card KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.knownKpi}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {knownWords.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.stats.knownSubPrefix}
            {knownPct}
            {t.stats.knownSubSuffix}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.unknownKpi}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {unknownWords.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.stats.unknownSub}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.addedTodayKpi}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {todayAddedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.stats.totalWordsSub}: {words.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-sky-500" />
            <span>{t.stats.studyTimeKpi}</span>
          </p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatDuration(todayStudySeconds, lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t.stats.totalStudySub}: {formatDuration(studyTime.totalSeconds, lang)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#131924] col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.accuracyKpi}
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
            {accuracy}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {history.length} · CEFR {grammarProgress.estimatedLevel}
          </p>
        </div>
      </div>

      {/* CEFR Level Distribution Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.stats.cefrBreakdownTitle}
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {t.stats.knownOverTotal}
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

      {/* Weak Topics & Topic Mastery Analytics */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.stats.weakTopicsTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.stats.weakTopicsSub}
            </p>
          </div>
          {onGoToTasks && (
            <button
              type="button"
              onClick={onGoToTasks}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{t.stats.practiceWeakBtn}</span>
            </button>
          )}
        </div>

        {sortedTopicStats.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t.stats.weakTopicsEmpty}
          </p>
        ) : (
          <div className="max-h-[300px] overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sortedTopicStats.map((rec) => {
              const avgPct =
                rec.totalCount > 0
                  ? Math.round((rec.correctCount / rec.totalCount) * 100)
                  : 0;
              const isWeak = avgPct < 80 || rec.lastPct < 80;
              return (
                <div
                  key={rec.topicKey}
                  className={`rounded-lg border p-3.5 space-y-2 ${
                    isWeak
                      ? 'border-amber-500/40 bg-amber-500/5'
                      : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0B0F17]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                      {rec.topicName}
                    </p>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                        isWeak
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {avgPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={isWeak ? 'h-full bg-amber-500' : 'h-full bg-emerald-500'}
                      style={{ width: `${avgPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {rec.correctCount}/{rec.totalCount}
                    </span>
                    <span>
                      {isWeak ? t.tasks.needsAttentionBadge : t.tasks.strongBadge}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Grammar Difficulty Stats & TOEFL 5.0+ Readiness */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-emerald-500 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t.stats.grammarToeflTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.stats.grammarToeflSub}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-[#0B0F17]">
              {t.stats.highestToefl}{' '}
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
                {t.stats.goToExamsBtn}
              </button>
            )}
          </div>
        </div>

        {challengeAttempts.length > 0 && grammarDifficultyStats.pendingRetakes.length > 0 ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                {t.grammar.retakeWarningTitle} ({grammarDifficultyStats.pendingRetakes.length})
              </p>
              <p className="text-xs opacity-90">
                {grammarDifficultyStats.pendingRetakes
                  .map((a) => `${a.unitRange} · ${a.difficulty} (${a.percentage}%)`)
                  .join(' · ')}
              </p>
            </div>
          </div>
        ) : challengeAttempts.length > 0 ? (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span className="font-semibold">{t.grammar.passedNoticeTitle}</span>
          </div>
        ) : null}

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
                      CEFR {row.meta.cefr} · {row.meta.passThresholdPct}%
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
                      ? t.stats.notTakenLabel
                      : latestNeedsRetake
                      ? t.stats.retakeLabel
                      : t.stats.passedLabel}
                  </span>
                </div>

                {hasAttempts && row.bestAttempt && (
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums font-mono">
                    <span className="text-slate-700 dark:text-slate-200">
                      #{row.attemptsCount}
                    </span>
                    <span className="text-slate-900 dark:text-slate-100">
                      {row.bestAttempt.percentage}% / {row.avgPct}%
                    </span>
                    <span className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {row.bestAttempt.toeflBand.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* GitHub-Style Daily Contribution Heatmap + Searchable/Scrollable Daily Words */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.stats.heatmapTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t.stats.heatmapSub}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono tabular-nums">
              {t.stats.streakLabel}{' '}
              <strong>
                {currentStreak} {t.stats.daysUnit}
              </strong>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">{t.stats.lessLabel}</span>
              <span className="h-3 w-3 rounded-[3px] border border-slate-200/80 bg-slate-100 dark:border-slate-800 dark:bg-[#0B0F17]" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-200 dark:bg-emerald-950" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-400 dark:bg-emerald-800" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-500 dark:bg-emerald-600" />
              <span className="h-3 w-3 rounded-[3px] bg-emerald-600 dark:bg-emerald-400" />
              <span className="text-slate-400">{t.stats.moreLabel}</span>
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
                {weekdayLabels.map((label, idx) => (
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
                          aria-label={`${cell.dateKey}: ${cell.wordsCount}`}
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
              <span className="font-medium text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                {formatReadableDate(hoveredCell.dateKey, lang)} ({hoveredCell.dateKey}):{' '}
                {hoveredCell.wordsCount} · {hoveredCell.testsCount} ·{' '}
                {hoveredCell.studyMinutes}m
              </span>
            ) : (
              <span>{t.stats.hoverPrompt}</span>
            )}
          </div>

          {activeDaysSorted.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span>{t.stats.activeDaysLabel}</span>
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
                  {dk === todayKey ? t.stats.todayLabel : dk}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected Day Words & Daily JSON Export + Search & Scroll */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4 dark:border-slate-800 dark:bg-[#0B0F17]/70">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-emerald-500 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selectedDateKey === todayKey
                    ? `${t.stats.addedTodayHeader} (${selectedDateKey})`
                    : `${formatReadableDate(selectedDateKey, lang)} · ${t.stats.addedOnDateSuffix}`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {selectedDayWords.length} · {selectedDayTests.length} ·{' '}
                  {formatDuration(selectedDaySeconds, lang)}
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
                  {copiedDayJson ? t.stats.copiedDayJson : t.stats.copyDayJson}
                </span>
              </button>

              <button
                type="button"
                disabled={selectedDayWords.length === 0}
                onClick={handleDownloadDayJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.stats.downloadJson}</span>
              </button>
            </div>
          </div>

          {selectedDayWords.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={daySearch}
                onChange={(e) => setDaySearch(e.target.value)}
                placeholder={t.stats.daySearchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
              />
              {daySearch && (
                <button
                  type="button"
                  onClick={() => setDaySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {selectedDayWords.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
              {t.stats.noWordsDay}
            </p>
          ) : filteredDayWords.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
              {t.stats.noMatchingWords}
            </p>
          ) : (
            <div className="max-h-[340px] overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredDayWords.map((w) => (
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
                      {getWordMeaning(w, effectiveMeaningLang)}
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
                      {w.status === 'known' ? t.vocab.knownBadge : t.vocab.unknownBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(w.word, { rate: 0.9 })}
                      aria-label={w.word}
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
            {t.stats.masteryProgressTitle}
          </span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {knownWords.length} {t.stats.knownWordLabel} / {unknownWords.length}{' '}
            {t.stats.unknownWordLabel}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-500/20">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${knownPct}%` }}
          />
        </div>
      </div>

      {/* Scrollable + Searchable Unknown/Known Words Table + Test History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="border-b border-slate-200 px-5 py-4 space-y-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {listView === 'unknown'
                  ? t.stats.unknownTableTitle
                  : t.stats.knownTableTitle}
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
                  {t.vocab.unknownTab} ({unknownWords.length})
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
                  {t.vocab.knownTab} ({knownWords.length})
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder={t.stats.searchWordsPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              {tableSearch && (
                <button
                  type="button"
                  onClick={() => setTableSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {visibleList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.stats.noMatchingWords}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[340px] lg:max-h-[460px] overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-white text-xs text-slate-500 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">{t.stats.colEnglishWord}</th>
                    <th className="px-3 py-3 font-medium">{t.stats.colLevel}</th>
                    <th className="px-4 py-3 font-medium">{t.stats.colMeaning}</th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t.stats.colCorrectWrong}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">{t.stats.colAudio}</th>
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
                        {getWordMeaning(w, effectiveMeaningLang)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {w.correctCount} / {w.wrongCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => speakEnglish(w.word, { rate: 0.9 })}
                          aria-label={w.word}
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
              {t.stats.recentTestsTitle}
            </h2>
          </div>
          {history.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.stats.noTestsYet}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-[460px] overflow-y-auto">
              {history.slice(0, 15).map((rec) => {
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
                        {t.stats.demotedPrefix} {rec.demotedWords.join(', ')}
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
