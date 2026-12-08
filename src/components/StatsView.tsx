import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Lightbulb,
  Loader2,
  Play,
  Search,
  Sparkles,
  Trash2,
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
  AdaptiveState,
  AnalyzedText,
  AppLanguage,
  CEFR_LEVELS,
  CefrExamAttempt,
  CefrExamPaper,
  DailyTasksState,
  GRAMMAR_DIFFICULTIES,
  GrammarChallengeAttempt,
  GrammarProgressData,
  ListeningItem,
  MistakeCategory,
  MistakeRecord,
  MistakeSkill,
  ReadingSpeedRecord,
  StudyTimeData,
  TestResultRecord,
  ToeflAttemptRecord,
  TopicStatRecord,
  VocabWord,
  WritingSubmission,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import {
  buildErrorAnalyzerReport,
  buildLearningOutcomes,
  buildToeflEstimate,
  evaluateAchievements,
} from '../utils/adaptiveEngine';
import { buildOfflineCoachDiagnosis } from '../utils/mistakeAdvisor';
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
  texts?: AnalyzedText[];
  listeningItems?: ListeningItem[];
  writingSubmissions?: WritingSubmission[];
  cefrExamPapers?: CefrExamPaper[];
  cefrExamAttempts?: CefrExamAttempt[];
  toeflAttempts?: ToeflAttemptRecord[];
  readingSpeedLogs?: ReadingSpeedRecord[];
  adaptiveState?: AdaptiveState;
  dailyTasks?: DailyTasksState;
  mistakes?: MistakeRecord[];
  history: TestResultRecord[];
  studyTime: StudyTimeData;
  grammarProgress: GrammarProgressData;
  challengeAttempts: GrammarChallengeAttempt[];
  topicStats: Record<string, TopicStatRecord>;
  canUseAi?: boolean;
  onClearMistake?: (id: string) => void;
  onClearAllMistakes?: () => void;
  onResolveMistakeCategory?: (category: MistakeCategory) => void;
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
  texts = [],
  listeningItems = [],
  writingSubmissions = [],
  cefrExamPapers = [],
  cefrExamAttempts = [],
  toeflAttempts = [],
  readingSpeedLogs = [],
  adaptiveState,
  dailyTasks,
  mistakes = [],
  history,
  studyTime,
  grammarProgress,
  challengeAttempts,
  topicStats,
  canUseAi = true,
  onClearMistake,
  onClearAllMistakes,
  onResolveMistakeCategory,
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
  const [mistakeFilter, setMistakeFilter] = useState<'all' | MistakeSkill>('all');
  const [isAskingCoach, setIsAskingCoach] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [aiAdvice, setAiAdvice] = useState<{
    summary: string;
    patterns: Array<{ title: string; detail: string; action: string }>;
    recommendations: string[];
  } | null>(null);

  // Error Drill Modal State
  const [activeDrillCategory, setActiveDrillCategory] = useState<MistakeCategory | null>(null);
  const [drillData, setDrillData] = useState<{
    ruleSummary: string;
    questions: Array<{
      id: string;
      prompt: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }>;
  } | null>(null);
  const [drillAnswers, setDrillAnswers] = useState<Record<string, number>>({});
  const [drillSubmitted, setDrillSubmitted] = useState(false);
  const [isGeneratingDrill, setIsGeneratingDrill] = useState(false);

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

  const effectiveDailyTasks: DailyTasksState = useMemo(
    () =>
      dailyTasks ?? {
        dateKey: todayKey,
        unlockedStageIndex: 0,
        stageProgress: {},
        completedDaysCount: 0,
      },
    [dailyTasks, todayKey]
  );

  const errorClusters = useMemo(() => buildErrorAnalyzerReport(mistakes), [mistakes]);

  const learningOutcomes = useMemo(
    () =>
      buildLearningOutcomes({
        words,
        topicStats,
        writingSubmissions,
        readingSpeedLogs,
        cefrExamAttempts,
      }),
    [words, topicStats, writingSubmissions, readingSpeedLogs, cefrExamAttempts]
  );

  const toeflSummary = useMemo(
    () =>
      buildToeflEstimate({
        toeflAttempts,
        topicStats,
        writingSubmissions,
        cefrExamAttempts,
        challengeAttempts,
        targetBand: adaptiveState?.targetToeflBand ?? 5.0,
      }),
    [toeflAttempts, topicStats, writingSubmissions, cefrExamAttempts, challengeAttempts, adaptiveState?.targetToeflBand]
  );

  const achievements = useMemo(
    () =>
      evaluateAchievements({
        words,
        adaptiveState: adaptiveState ?? {
          lastActiveTab: 'vocabulary',
          lastLessonTitle: 'Vocabulary & SRS',
          targetToeflBand: 5.0,
          dailyGoalMinutes: 25,
          streakDays: 1,
          lastStudyDateKey: todayKey,
          unlockedAchievements: [],
          pendingBackgroundSyncCount: 0,
        },
        toeflAttempts,
        writingSubmissions,
        mistakes,
      }),
    [words, adaptiveState, toeflAttempts, writingSubmissions, mistakes, todayKey]
  );

  const offlineDiagnosis = useMemo(
    () =>
      buildOfflineCoachDiagnosis({
        lang,
        words,
        mistakes,
        challengeAttempts,
        grammarProgress,
        topicStats,
        writingSubmissions,
        cefrExamAttempts,
        dailyTasks: effectiveDailyTasks,
      }),
    [
      lang,
      words,
      mistakes,
      challengeAttempts,
      grammarProgress,
      topicStats,
      writingSubmissions,
      cefrExamAttempts,
      effectiveDailyTasks,
    ]
  );

  const allSkillsOverview = useMemo(() => {
    const mistakeCountBySkill: Record<MistakeSkill, number> = {
      vocabulary: 0,
      grammar: 0,
      listening: 0,
      speaking: 0,
      reading: 0,
      writing: 0,
      games: 0,
      exams: 0,
      tasks: 0,
    };
    for (const m of mistakes) {
      mistakeCountBySkill[m.skill] = (mistakeCountBySkill[m.skill] ?? 0) + 1;
    }

    const avgFromTopics = (cats: TopicStatRecord['category'][], keyPrefix?: string) => {
      const matching = Object.values(topicStats).filter((rec) => {
        if (keyPrefix && rec.topicKey.startsWith(keyPrefix)) return true;
        return cats.includes(rec.category);
      });
      if (!matching.length) return null;
      const total = matching.reduce((s, r) => s + r.totalCount, 0);
      const correct = matching.reduce((s, r) => s + r.correctCount, 0);
      return total > 0 ? Math.round((correct / total) * 100) : null;
    };

    const wordsWithImages = words.filter((w) => Boolean(w.imageUrl)).length;
    const listeningAvg = avgFromTopics(['listening']);
    const speakingAvg = avgFromTopics(['speaking']);
    const readingAvg = avgFromTopics([], 'reading-');
    const writingAvg = writingSubmissions.length
      ? Math.round(
          writingSubmissions.reduce((s, w) => s + w.scorePct, 0) /
            writingSubmissions.length
        )
      : null;
    const gamesAvg = history.length
      ? Math.round(
          history.reduce(
            (s, h) => s + (h.totalQuestions > 0 ? (h.correctCount / h.totalQuestions) * 100 : 0),
            0
          ) / history.length
        )
      : null;
    const bestExam = cefrExamAttempts.reduce<CefrExamAttempt | null>(
      (best, cur) => (!best || cur.scorePct > best.scorePct ? cur : best),
      null
    );
    const passedTodayCount = Object.values(effectiveDailyTasks.stageProgress).filter(
      (s) => s.passed
    ).length;

    return [
      {
        skill: 'vocabulary' as MistakeSkill,
        label: t.stats.skillVocab,
        mainMetric: `${knownWords.length}/${words.length}`,
        subMetric: `${knownPct}% · ${wordsWithImages} img`,
        mistakesCount: mistakeCountBySkill.vocabulary,
      },
      {
        skill: 'grammar' as MistakeSkill,
        label: t.stats.skillGrammar,
        mainMetric: `CEFR ${grammarProgress.estimatedLevel}`,
        subMetric: `${grammarProgress.completedUnits.length} units · ${challengeAttempts.length} tests`,
        mistakesCount: mistakeCountBySkill.grammar,
      },
      {
        skill: 'listening' as MistakeSkill,
        label: t.stats.skillListening,
        mainMetric: listeningAvg !== null ? `${listeningAvg}%` : `${listeningItems.length}`,
        subMetric: `${listeningItems.length} tracks`,
        mistakesCount: mistakeCountBySkill.listening,
      },
      {
        skill: 'speaking' as MistakeSkill,
        label: t.stats.skillSpeaking,
        mainMetric: speakingAvg !== null ? `${speakingAvg}%` : '—',
        subMetric: `${Object.values(topicStats).filter((r) => r.category === 'speaking').reduce((s, r) => s + r.attempts, 0)} rec`,
        mistakesCount: mistakeCountBySkill.speaking,
      },
      {
        skill: 'reading' as MistakeSkill,
        label: t.stats.skillReading,
        mainMetric: readingAvg !== null ? `${readingAvg}%` : `${texts.length}`,
        subMetric: `${texts.length} texts`,
        mistakesCount: mistakeCountBySkill.reading,
      },
      {
        skill: 'writing' as MistakeSkill,
        label: t.stats.skillWriting,
        mainMetric: writingAvg !== null ? `${writingAvg}%` : '0',
        subMetric: `${writingSubmissions.length} essays`,
        mistakesCount: mistakeCountBySkill.writing,
      },
      {
        skill: 'games' as MistakeSkill,
        label: t.stats.skillGames,
        mainMetric: gamesAvg !== null ? `${gamesAvg}%` : '0',
        subMetric: `${history.length} rounds`,
        mistakesCount: mistakeCountBySkill.games,
      },
      {
        skill: 'exams' as MistakeSkill,
        label: t.stats.skillExams,
        mainMetric: bestExam ? `${bestExam.scorePct}%` : `${cefrExamPapers.length}`,
        subMetric: bestExam
          ? `${bestExam.recommendedLevel} (${cefrExamAttempts.length})`
          : `${cefrExamPapers.length} papers`,
        mistakesCount: mistakeCountBySkill.exams,
      },
      {
        skill: 'tasks' as MistakeSkill,
        label: t.stats.skillTasks,
        mainMetric: `${passedTodayCount}/5`,
        subMetric: `${effectiveDailyTasks.completedDaysCount} ${t.stats.daysUnit}`,
        mistakesCount: mistakeCountBySkill.tasks,
      },
    ];
  }, [
    mistakes,
    topicStats,
    words,
    knownWords.length,
    knownPct,
    grammarProgress,
    challengeAttempts.length,
    listeningItems.length,
    texts.length,
    writingSubmissions,
    history,
    cefrExamPapers.length,
    cefrExamAttempts,
    effectiveDailyTasks,
    t.stats,
  ]);

  const filteredMistakes = useMemo(() => {
    if (mistakeFilter === 'all') return mistakes;
    return mistakes.filter((m) => m.skill === mistakeFilter);
  }, [mistakes, mistakeFilter]);

  const handleStartErrorDrill = async (cat: MistakeCategory) => {
    setActiveDrillCategory(cat);
    setDrillAnswers({});
    setDrillSubmitted(false);
    setDrillData(null);
    setIsGeneratingDrill(true);

    const cluster = errorClusters.find((c) => c.category === cat);
    try {
      const res = await apiPostJson('/api/errors/drill', {
        category: cat,
        sampleMistakes: cluster?.sampleMistakes || [],
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Drill error');
      setDrillData(data);
    } catch {
      // Offline fallback drill
      setDrillData({
        ruleSummary:
          lang === 'ru'
            ? 'Повторите ключевое правило и выполните тренировочные упражнения.'
            : lang === 'en'
            ? 'Review the core rule and complete practice questions.'
            : 'Esasy düzgünü gaýtalap, aşakdaky maşklary ýerine ýetiriň.',
        questions: [
          {
            id: 'd-1',
            prompt: 'Choose the correct form in context.',
            options: ['Option A', 'Option B', 'Option C', 'Option D'],
            correctIndex: 0,
            explanation: 'Correct usage relies on contextual rules.',
          },
        ],
      });
    } finally {
      setIsGeneratingDrill(false);
    }
  };

  const handleAskAiCoach = async () => {
    if (isAskingCoach) return;
    setIsAskingCoach(true);
    setCoachError(null);
    try {
      const res = await apiPostJson('/api/stats/advice', {
        uiLang: lang,
        mistakes: mistakes.slice(0, 40).map((m) => ({
          skill: m.skill,
          topic: m.topic,
          prompt: m.itemPrompt,
          userAnswer: m.userAnswer,
          expectedAnswer: m.expectedAnswer,
        })),
        weakTopics: sortedTopicStats
          .filter((rec) => rec.attempts > 0 && rec.lastPct < 80)
          .slice(0, 8),
        weakWords: unknownWords
          .filter((w) => w.wrongCount > 0)
          .sort((a, b) => b.wrongCount - a.wrongCount)
          .slice(0, 12)
          .map((w) => ({ word: w.word, level: w.level, wrongCount: w.wrongCount })),
        summary: {
          knownWords: knownWords.length,
          totalWords: words.length,
          estimatedLevel: grammarProgress.estimatedLevel,
          writingCount: writingSubmissions.length,
          examsCount: cefrExamAttempts.length,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'AI advice failed');
      }
      setAiAdvice({
        summary: String(data?.summary || offlineDiagnosis.summary),
        patterns: Array.isArray(data?.patterns) ? data.patterns : [],
        recommendations: Array.isArray(data?.recommendations) ? data.recommendations : [],
      });
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'AI Coach error');
    } finally {
      setIsAskingCoach(false);
    }
  };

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

      {/* ==================== Dilçi 2.0: AI Error Analyzer & Root-Cause Hub ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ru'
                ? 'AI Анализатор ошибок и корневых причин'
                : lang === 'en'
                ? 'AI Error Analyzer & Root-Cause Hub'
                : 'AI Ýalňyşlyk Seljermesi we Kök Sebäpler'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ru'
                ? 'Кластеризация ошибок по категориям с интерактивными мини-тренировками.'
                : lang === 'en'
                ? 'Clusters grammar & skill mistakes into actionable remedial drills.'
                : 'Ýalňyşlyklaryňyzy kategoriýalar boýunça toparlap, maksatly maşklary hödürleýär.'}
            </p>
          </div>
        </div>

        {errorClusters.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
            {lang === 'ru'
              ? 'Отлично! Пока нет зарегистрированных ошибок. Продолжайте в том же духе!'
              : lang === 'en'
              ? 'Wonderful! No recorded mistakes yet. Keep up the excellent work!'
              : 'Gowy! Entek ýalňyşlyk ýok. Başarnygyňyzy dowam ediň!'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {errorClusters.map((cluster) => {
              const label =
                effectiveMeaningLang === 'ru'
                  ? cluster.labelRu
                  : effectiveMeaningLang === 'en'
                  ? cluster.labelEn
                  : cluster.labelTk;
              const tip =
                effectiveMeaningLang === 'ru'
                  ? cluster.ruleTipRu
                  : effectiveMeaningLang === 'en'
                  ? cluster.ruleTipEn
                  : cluster.ruleTipTk;

              return (
                <div
                  key={cluster.category}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {label}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {cluster.count} {lang === 'ru' ? 'ошибок' : lang === 'en' ? 'mistakes' : 'ýalňyşlyk'} ·{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          {cluster.unresolvedCount} {lang === 'ru' ? 'активных' : lang === 'en' ? 'unresolved' : 'işjeň'}
                        </strong>
                      </p>
                    </div>
                    {cluster.unresolvedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleStartErrorDrill(cluster.category)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="h-3 w-3" />
                        <span>{lang === 'ru' ? 'Маскы (8)' : lang === 'en' ? 'Drill (8)' : 'Maşk (8)'}</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 italic">{tip}</p>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <span className="font-mono text-[10px] text-slate-400">
                      {cluster.sampleMistakes.length} {lang === 'ru' ? 'примеров' : lang === 'en' ? 'samples' : 'mysal'}
                    </span>
                    {onResolveMistakeCategory && cluster.unresolvedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onResolveMistakeCategory(cluster.category)}
                        className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 cursor-pointer"
                      >
                        {lang === 'ru' ? 'Отметить решёнными' : lang === 'en' ? 'Mark Resolved' : 'Çözüldi diýip belle'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================== Dilçi 2.0: True Learning Outcomes & Retention ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ru'
              ? 'Результаты обучения и удержания памяти'
              : lang === 'en'
              ? 'True Learning Outcomes & Retention'
              : 'Hakyky Okuw Netijeleri we Ýatda Saklaýyş'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ru'
              ? 'Метрики усвоения по 4 навыкам, скорость чтения (WPM) и 7/30-дневное удержание.'
              : lang === 'en'
              ? 'Skill mastery ratios, reading WPM speed, and 7-day / 30-day vocabulary retention.'
              : '4başarnyga görä özleşdiriş, okaýyş tizligi (WPM) we 7/30 günlük ýatda saklaýyş.'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'ru' ? 'Удержание слов' : lang === 'en' ? 'Vocab Retention' : 'Söz Ýatda Saklaýyş'}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {learningOutcomes.vocabRetentionPct}%
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'ru' ? 'Мастерство грамматики' : lang === 'en' ? 'Grammar Mastery' : 'Grammatika Özleşdirmesi'}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
              {learningOutcomes.grammarMasteryPct}%
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'ru' ? 'Скорость чтения (WPM)' : lang === 'en' ? 'Reading Speed (WPM)' : 'Okaýyş Tizligi (WPM)'}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
              {learningOutcomes.avgReadingWpm} <span className="text-xs font-normal">wpm</span>
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'ru' ? 'Удержание 7 дней' : lang === 'en' ? '7-Day Retention' : '7 Günlük Ýatda Saklaýyş'}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {learningOutcomes.retention7dPct}%
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'ru' ? 'Удержание 30 дней' : lang === 'en' ? '30-Day Retention' : '30 Günlük Ýatda Saklaýyş'}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {learningOutcomes.retention30dPct}%
            </p>
          </div>
        </div>
      </div>

      {/* ==================== Dilçi 2.0: TOEFL 2026 Progress Tracker & Achievements ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ru' ? 'Прогресс к цели TOEFL 5.0+' : lang === 'en' ? 'TOEFL 5.0+ Goal Progress' : 'TOEFL 5.0+ Maksadyna Ýetiş'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ru'
                  ? 'Оценочный балл 1.0–6.0 (не официальный ETS) со сравнением по разделам.'
                  : lang === 'en'
                  ? 'Estimated 1.0–6.0 band score (NOT official ETS) across all 4 exam sections.'
                  : 'Çaklama 1.0–6.0 bal şkalasy (resmi ETS däl) we 4 bölüm boýunça seljerme.'}
              </p>
            </div>
            <span className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
              {lang === 'ru' ? 'Цель:' : lang === 'en' ? 'Goal:' : 'Maksat:'} {toeflSummary.targetBand.toFixed(1)} / 6.0 (CEFR C1)
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                {toeflSummary.overallBand.toFixed(1)} / 6.0
              </span>
              <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                CEFR {toeflSummary.cefrEquivalent}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(['reading', 'listening', 'writing', 'speaking'] as Array<keyof typeof toeflSummary.sectionBands>).map(
                (sec) => (
                  <div key={sec} className="rounded bg-white p-2.5 dark:bg-[#131924]">
                    <p className="text-[10px] uppercase text-slate-500">{sec}</p>
                    <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {toeflSummary.sectionBands[sec].toFixed(1)}
                    </p>
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Achievements */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ru' ? 'Достижения и значки' : lang === 'en' ? 'Achievements & Badges' : 'Gazanan Ýetenliklerim'}
            </h2>
            <Award className="h-5 w-5 text-emerald-500" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[220px] overflow-y-auto">
            {achievements.map((ach) => {
              const title =
                effectiveMeaningLang === 'ru'
                  ? ach.titleRu
                  : effectiveMeaningLang === 'en'
                  ? ach.titleEn
                  : ach.titleTk;
              return (
                <div
                  key={ach.id}
                  className={`rounded-lg border p-3 flex items-center gap-3 text-xs ${
                    ach.unlocked
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-semibold'
                      : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-[#0B0F17]'
                  }`}
                >
                  <Award className={`h-4 w-4 shrink-0 ${ach.unlocked ? 'text-emerald-500' : 'text-slate-400'}`} />
                  <span className="truncate">{title}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* All 8 Skills + Daily Tasks Coverage Grid */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t.stats.skillsOverviewTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.stats.skillsOverviewSub}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {allSkillsOverview.map((item) => (
            <div
              key={item.skill}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {item.label}
                </span>
                {item.mistakesCount > 0 && (
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                    {item.mistakesCount}
                  </span>
                )}
              </div>
              <p className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                {item.mainMetric}
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {item.subMetric}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Personalized Study Coach (Offline Rule Analyzer + Gemini / Ollama Gemma AI Coach) */}
      <div className="rounded-xl border border-emerald-500/30 bg-white p-4 sm:p-6 space-y-4 dark:border-emerald-500/25 dark:bg-[#131924]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Lightbulb className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {t.stats.coachTitle}
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    aiAdvice
                      ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {aiAdvice ? t.stats.coachAiBadge : t.stats.coachOfflineBadge}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.stats.coachSub}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isAskingCoach}
            onClick={() => void handleAskAiCoach()}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer dark:bg-violet-500 dark:text-slate-950"
          >
            {isAskingCoach ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bot className="h-3.5 w-3.5" />
            )}
            <span>{isAskingCoach ? t.stats.askingAiCoach : t.stats.askAiCoachBtn}</span>
          </button>
        </div>

        {coachError && (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {coachError}
          </p>
        )}

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {offlineDiagnosis.headline}
          </p>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {aiAdvice?.summary || offlineDiagnosis.summary}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0F17]/60">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t.stats.coachRecsTitle}</span>
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {(aiAdvice?.recommendations?.length
                ? aiAdvice.recommendations
                : offlineDiagnosis.recommendations
              ).map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0F17]/60">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t.stats.coachPatternsTitle}
            </h3>
            {(aiAdvice?.patterns?.length ? aiAdvice.patterns : offlineDiagnosis.patterns).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.stats.mistakeEmpty}</p>
            ) : (
              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                {(aiAdvice?.patterns?.length ? aiAdvice.patterns : offlineDiagnosis.patterns).map(
                  (pat, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-[#131924]"
                    >
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {pat.title}
                      </p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-400">{pat.detail}</p>
                      <p className="mt-1 font-medium text-emerald-700 dark:text-emerald-400">
                        → {pat.action}
                      </p>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filterable Mistake Journal across All Sections */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.stats.mistakeJournalTitle} ({mistakes.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.stats.mistakeJournalSub}
            </p>
          </div>
          {mistakes.length > 0 && onClearAllMistakes && (
            <button
              type="button"
              onClick={onClearAllMistakes}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.stats.clearAllMistakesBtn}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setMistakeFilter('all')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
              mistakeFilter === 'all'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0B0F17] dark:text-slate-300'
            }`}
          >
            {t.stats.mistakeFilterAll} ({mistakes.length})
          </button>
          {allSkillsOverview.map((sk) => (
            <button
              key={sk.skill}
              type="button"
              onClick={() => setMistakeFilter(sk.skill)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                mistakeFilter === sk.skill
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0B0F17] dark:text-slate-300'
              }`}
            >
              {sk.label} ({sk.mistakesCount})
            </button>
          ))}
        </div>

        {filteredMistakes.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
            {t.stats.mistakeEmpty}
          </p>
        ) : (
          <div className="max-h-[340px] overflow-y-auto pr-1 space-y-2.5">
            {filteredMistakes.slice(0, 80).map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5 dark:border-slate-800 dark:bg-[#0B0F17]/70"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      {m.skill}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {m.topic}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {new Date(m.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  {onClearMistake && (
                    <button
                      type="button"
                      onClick={() => onClearMistake(m.id)}
                      aria-label="Remove mistake"
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-slate-900 dark:text-slate-100">{m.itemPrompt}</p>

                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span className="text-rose-600 dark:text-rose-400">
                    {t.stats.yourAnswerLabel}: <strong>{m.userAnswer || '—'}</strong>
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {t.stats.expectedAnswerLabel}: <strong>{m.expectedAnswer}</strong>
                  </span>
                </div>

                {m.explanation && (
                  <p className="text-slate-600 dark:text-slate-400">{m.explanation}</p>
                )}
              </div>
            ))}
          </div>
        )}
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

      {/* Error Drill Modal */}
      {activeDrillCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-2xl dark:border-slate-800 dark:bg-[#131924] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {lang === 'ru' ? 'Целевая мини-тренировка' : lang === 'en' ? 'Targeted Remedial Drill' : 'Ýöriteleşdirilen Maşk'}
                </h3>
                <p className="text-xs font-mono text-sky-600 dark:text-sky-400 uppercase">
                  {activeDrillCategory}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrillCategory(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isGeneratingDrill ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
                <p className="text-xs text-slate-500">
                  {lang === 'ru' ? 'Генерация упражнений...' : lang === 'en' ? 'Generating drill...' : 'Maşk döredilýär...'}
                </p>
              </div>
            ) : drillData ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-semibold mb-0.5">
                    {lang === 'ru' ? 'Правило:' : lang === 'en' ? 'Rule Summary:' : 'Düzgün gysgaça:'}
                  </p>
                  <p>{drillData.ruleSummary}</p>
                </div>

                <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                  {drillData.questions.map((q, qIdx) => {
                    const picked = drillAnswers[q.id];
                    const isRight = picked === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0F17]"
                      >
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          #{qIdx + 1} {q.prompt}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isPicked = picked === oIdx;
                            const isCorrectOpt = q.correctIndex === oIdx;
                            let cls = 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300';
                            if (drillSubmitted) {
                              if (isCorrectOpt) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                              else if (isPicked && !isCorrectOpt) cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                            } else if (isPicked) {
                              cls = 'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold';
                            }
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={drillSubmitted}
                                onClick={() => setDrillAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                                className={`rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${cls}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {drillSubmitted && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  {!drillSubmitted ? (
                    <button
                      type="button"
                      onClick={() => setDrillSubmitted(true)}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                    >
                      {lang === 'ru' ? 'Проверить тренировку' : lang === 'en' ? 'Submit Drill' : 'Maşky Barla'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveDrillCategory(null)}
                      className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 dark:bg-slate-100 dark:text-slate-950 cursor-pointer"
                    >
                      {lang === 'ru' ? 'Закрыть' : lang === 'en' ? 'Close' : 'Ýap'}
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
};
