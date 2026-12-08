import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  CEFR_LEVEL_EXAMS,
  GRAMMAR_UNITS,
  GrammarQuizItem,
  GrammarUnitModule,
  LevelExamSpec,
} from '../data/grammarCurriculum';
import {
  calculateToeflMetrics,
  DIFFICULTY_META,
  gradeChallengeTestOffline,
} from '../data/starterChallengeTests';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  GRAMMAR_DIFFICULTIES,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarDifficulty,
  GrammarProgressData,
  GrammarQuestion,
  MistakeRecord,
  TopicStatRecord,
  VocabWord,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import { speakEnglish } from '../utils/speech';

interface GrammarStudioProps {
  lang: AppLanguage;
  words: VocabWord[];
  grammarProgress: GrammarProgressData;
  challengeTests: GrammarChallengeTest[];
  challengeAttempts: GrammarChallengeAttempt[];
  topicStats?: Record<string, TopicStatRecord>;
  isOnline: boolean;
  canUseAi?: boolean;
  onToggleUnitComplete: (unitId: string) => void;
  onRecordLevelExam: (
    examId: LevelExamSpec['id'],
    score: number,
    total: number,
    weakUnits: string[]
  ) => void;
  onAddGrammarQuestions: (qs: GrammarQuestion[]) => void;
  onAddChallengeTest: (test: GrammarChallengeTest) => void;
  onRecordChallengeAttempt: (attempt: GrammarChallengeAttempt) => void;
  onRecordTopicStat: (
    topicKey: string,
    topicName: string,
    category: 'vocab' | 'grammar' | 'dictation',
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

export const GrammarStudio: React.FC<GrammarStudioProps> = ({
  lang,
  words,
  grammarProgress,
  challengeTests,
  challengeAttempts,
  topicStats = {},
  isOnline,
  canUseAi,
  onToggleUnitComplete,
  onRecordLevelExam,
  onAddGrammarQuestions,
  onAddChallengeTest,
  onRecordChallengeAttempt,
  onRecordTopicStat,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const aiReady = canUseAi ?? true;
  const loc = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;
  const [subTab, setSubTab] = useState<'units' | 'challenges' | 'exams'>('units');
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'A1' | 'A2' | 'B1'>('ALL');
  const [selectedUnitId, setSelectedUnitId] = useState<string>(GRAMMAR_UNITS[0].id);

  // Unit interactive quiz state
  const [unitAnswers, setUnitAnswers] = useState<Record<string, string>>({});
  const [unitChecked, setUnitChecked] = useState<Record<string, boolean>>({});
  const [isGeneratingUnitQs, setIsGeneratingUnitQs] = useState(false);
  const [unitAiQuestions, setUnitAiQuestions] = useState<Record<string, GrammarQuizItem[]>>({});
  const [unitNotice, setUnitNotice] = useState<string | null>(null);

  // Tiered Challenge Tests state (Beginner -> Advanced)
  const [challengeUnitId, setChallengeUnitId] = useState<string>('u-1-2');
  const [challengeDifficulty, setChallengeDifficulty] =
    useState<GrammarDifficulty>('Advanced');
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>('ch-u1-2-adv-1');
  const [challengeAnswers, setChallengeAnswers] = useState<Record<string, string>>({});
  const [activeAttemptResult, setActiveAttemptResult] =
    useState<GrammarChallengeAttempt | null>(null);
  const [isGeneratingChallenge, setIsGeneratingChallenge] = useState(false);
  const [isGradingChallenge, setIsGradingChallenge] = useState(false);
  const [challengeNotice, setChallengeNotice] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  // Level Exam state
  const [activeExam, setActiveExam] = useState<LevelExamSpec | null>(null);
  const [examIdx, setExamIdx] = useState(0);
  const [examChoices, setExamChoices] = useState<Record<string, string>>({});
  const [examFinished, setExamFinished] = useState(false);

  const filteredUnits = useMemo(() => {
    if (levelFilter === 'ALL') return GRAMMAR_UNITS;
    return GRAMMAR_UNITS.filter((u) => u.level === levelFilter);
  }, [levelFilter]);

  const activeUnit: GrammarUnitModule = useMemo(() => {
    return (
      filteredUnits.find((u) => u.id === selectedUnitId) ||
      filteredUnits[0] ||
      GRAMMAR_UNITS[0]
    );
  }, [filteredUnits, selectedUnitId]);

  const combinedUnitPractice = useMemo(() => {
    const extra = unitAiQuestions[activeUnit.id] ?? [];
    return [...activeUnit.practice, ...extra];
  }, [activeUnit, unitAiQuestions]);

  // CEFR Readiness Calculation: A1 -> A2 -> B1 -> B2
  const readiness = useMemo(() => {
    const knownA1 = words.filter((w) => w.level === 'A1' && w.status === 'known').length;
    const totalA1 = words.filter((w) => w.level === 'A1').length;
    const knownA2 = words.filter((w) => w.level === 'A2' && w.status === 'known').length;
    const totalA2 = words.filter((w) => w.level === 'A2').length;
    const knownB1 = words.filter((w) => w.level === 'B1' && w.status === 'known').length;
    const totalB1 = words.filter((w) => w.level === 'B1').length;

    const unitsA1 = GRAMMAR_UNITS.filter((u) => u.level === 'A1');
    const doneA1 = unitsA1.filter((u) => grammarProgress.completedUnits.includes(u.id)).length;
    const unitsA2 = GRAMMAR_UNITS.filter((u) => u.level === 'A2');
    const doneA2 = unitsA2.filter((u) => grammarProgress.completedUnits.includes(u.id)).length;
    const unitsB1 = GRAMMAR_UNITS.filter((u) => u.level === 'B1');
    const doneB1 = unitsB1.filter((u) => grammarProgress.completedUnits.includes(u.id)).length;

    return {
      knownA1,
      totalA1,
      knownA2,
      totalA2,
      knownB1,
      totalB1,
      doneA1,
      unitsA1Count: unitsA1.length,
      doneA2,
      unitsA2Count: unitsA2.length,
      doneB1,
      unitsB1Count: unitsB1.length,
    };
  }, [words, grammarProgress.completedUnits]);

  const handleGenerateUnitPractice = async () => {
    setIsGeneratingUnitQs(true);
    setUnitNotice(null);
    try {
      const res = await apiPostJson('/api/game/generate-grammar', {
        words: words.slice(0, 10).map((w) => ({
          word: w.word,
          tk: w.turkmenTranslation,
        })),
        count: 4,
        unitTopic: `${activeUnit.unitRange}: ${activeUnit.titleEn}`,
        level: activeUnit.level,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate questions.');
      const rawItems = Array.isArray(data.questions) ? data.questions : [];
      if (rawItems.length) {
        const mappedQuiz: GrammarQuizItem[] = rawItems.map(
          (q: GrammarQuestion, i: number) => ({
            id: `u-ai-${activeUnit.id}-${Date.now()}-${i}`,
            promptTk: q.promptTk,
            englishTemplate: q.englishTemplate || q.promptTk,
            expectedAnswers: q.expectedAnswers || [],
            explanationTk: q.explanationTk,
            unitRef: activeUnit.unitRange,
          })
        );
        setUnitAiQuestions((prev) => ({
          ...prev,
          [activeUnit.id]: [...(prev[activeUnit.id] ?? []), ...mappedQuiz],
        }));

        const savedForGames: GrammarQuestion[] = rawItems.map(
          (q: Omit<GrammarQuestion, 'id'>, i: number) => ({
            ...q,
            id: `g-unit-${Date.now()}-${i}`,
            unitRef: activeUnit.unitRange,
            level: activeUnit.level,
          })
        );
        onAddGrammarQuestions(savedForGames);
        setUnitNotice(`+${mappedQuiz.length}`);
      }
    } catch (err) {
      setUnitNotice(
        err instanceof Error ? err.message : 'Error generating questions.'
      );
    } finally {
      setIsGeneratingUnitQs(false);
    }
  };

  const startExam = (spec: LevelExamSpec) => {
    setActiveExam(spec);
    setExamIdx(0);
    setExamChoices({});
    setExamFinished(false);
  };

  const handleSelectExamAnswer = (questionId: string, option: string) => {
    setExamChoices((prev) => ({ ...prev, [questionId]: option }));
  };

  const handleFinishExam = () => {
    if (!activeExam) return;
    let score = 0;
    const weakUnits: string[] = [];
    const examMistakes: MistakeRecord[] = [];
    const now = Date.now();
    for (const q of activeExam.questions) {
      const rawPicked = (examChoices[q.id] ?? '').trim();
      const picked = rawPicked.toLowerCase();
      const ok = q.expectedAnswers.some((exp) => exp.trim().toLowerCase() === picked);
      if (ok) {
        score++;
      } else {
        if (!weakUnits.includes(q.unitRef)) {
          weakUnits.push(q.unitRef);
        }
        examMistakes.push({
          id: `m-gexam-${now}-${q.id}`,
          skill: 'grammar',
          topic: `${activeExam.title} (${q.unitRef})`,
          itemPrompt: q.englishTemplate ? `${q.promptTk} — ${q.englishTemplate}` : q.promptTk,
          userAnswer: rawPicked || '—',
          expectedAnswer: q.expectedAnswers[0] || '',
          explanation: q.explanationTk,
          timestamp: now,
        });
      }
    }
    if (examMistakes.length > 0 && onRecordMistakes) {
      onRecordMistakes(examMistakes);
    }
    onRecordLevelExam(activeExam.id, score, activeExam.questions.length, weakUnits);
    onRecordTopicStat(
      `exam-${activeExam.id}`,
      activeExam.title,
      'grammar',
      score,
      activeExam.questions.length
    );
    setExamFinished(true);
  };

  const isUnitCompleted = grammarProgress.completedUnits.includes(activeUnit.id);

  // Challenge Test computed data
  const challengeUnit: GrammarUnitModule = useMemo(() => {
    return GRAMMAR_UNITS.find((u) => u.id === challengeUnitId) || GRAMMAR_UNITS[0];
  }, [challengeUnitId]);

  const matchingChallenges = useMemo(() => {
    return challengeTests
      .filter(
        (t) => t.unitId === challengeUnit.id && t.difficulty === challengeDifficulty
      )
      .sort((a, b) => a.testNumber - b.testNumber);
  }, [challengeTests, challengeUnit.id, challengeDifficulty]);

  const activeChallengeTest: GrammarChallengeTest | null = useMemo(() => {
    if (!matchingChallenges.length) return null;
    return (
      matchingChallenges.find((t) => t.id === selectedChallengeId) ||
      matchingChallenges[0]
    );
  }, [matchingChallenges, selectedChallengeId]);

  // TOEFL 5.0+ Global Notification Metrics
  const toeflSummary = useMemo(() => {
    const latestByUnitDiff = new Map<string, GrammarChallengeAttempt>();
    for (const att of [...challengeAttempts].sort((a, b) => a.timestamp - b.timestamp)) {
      latestByUnitDiff.set(`${att.unitId}::${att.difficulty}`, att);
    }
    const pendingRetakes = Array.from(latestByUnitDiff.values()).filter((a) => a.needsRetake);
    const bestBand = challengeAttempts.reduce((m, a) => Math.max(m, a.toeflBand), 0);

    const byDifficulty = GRAMMAR_DIFFICULTIES.map((diff) => {
      const list = challengeAttempts.filter((a) => a.difficulty === diff);
      const bestPct = list.reduce((m, a) => Math.max(m, a.percentage), 0);
      const avgPct = list.length
        ? Math.round(list.reduce((s, a) => s + a.percentage, 0) / list.length)
        : 0;
      const latest = list.length
        ? [...list].sort((a, b) => b.timestamp - a.timestamp)[0]
        : null;
      return {
        difficulty: diff,
        count: list.length,
        bestPct,
        avgPct,
        bestBand: list.reduce((m, a) => Math.max(m, a.toeflBand), 0),
        latest,
      };
    });

    return {
      pendingRetakes,
      bestBand,
      byDifficulty,
    };
  }, [challengeAttempts]);

  const handleOpenChallengesForUnit = (unitId: string, diff?: GrammarDifficulty) => {
    setChallengeUnitId(unitId);
    if (diff) setChallengeDifficulty(diff);
    setActiveAttemptResult(null);
    setChallengeAnswers({});
    setChallengeNotice(null);
    setSubTab('challenges');
  };

  const handleGenerateChallengeTest = async () => {
    setIsGeneratingChallenge(true);
    setChallengeNotice(null);
    try {
      const existingForPair = challengeTests.filter(
        (t) => t.unitId === challengeUnit.id && t.difficulty === challengeDifficulty
      );
      const seenPrompts = existingForPair.flatMap((t) =>
        t.sections.flatMap((s) => s.items.map((it) => it.prompt))
      );
      const nextTestNumber =
        existingForPair.reduce((max, t) => Math.max(max, t.testNumber || 0), 0) + 1;

      const res = await apiPostJson('/api/grammar/generate-challenge', {
        unitId: challengeUnit.id,
        unitRange: challengeUnit.unitRange,
        unitTitleEn: challengeUnit.titleEn,
        unitTitleTk: challengeUnit.titleTk,
        difficulty: challengeDifficulty,
        nextTestNumber,
        seenPrompts,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate test.');
      if (!data.test) throw new Error('Empty test payload.');

      const createdTest: GrammarChallengeTest = data.test;
      onAddChallengeTest(createdTest);
      setSelectedChallengeId(createdTest.id);
      setChallengeAnswers({});
      setActiveAttemptResult(null);
      setChallengeNotice({
        type: 'info',
        text: `${createdTest.title} (${createdTest.totalPoints} pts)`,
      });
    } catch (err) {
      setChallengeNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error generating test.',
      });
    } finally {
      setIsGeneratingChallenge(false);
    }
  };

  const handleSubmitChallengeTest = async () => {
    if (!activeChallengeTest) return;
    setIsGradingChallenge(true);
    setChallengeNotice(null);
    try {
      let attempt: GrammarChallengeAttempt;
      if (aiReady) {
        try {
          const res = await apiPostJson('/api/grammar/grade-challenge', {
            testTitle: activeChallengeTest.title,
            difficulty: activeChallengeTest.difficulty,
            unitRange: activeChallengeTest.unitRange,
            sections: activeChallengeTest.sections,
            userAnswers: challengeAnswers,
            uiLang: lang,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Grading failed.');
          const metrics = calculateToeflMetrics(
            activeChallengeTest.difficulty,
            Number(data.scorePoints) || 0,
            Number(data.maxPoints) || activeChallengeTest.totalPoints
          );
          attempt = {
            id: `att-${Date.now()}`,
            testId: activeChallengeTest.id,
            testTitle: activeChallengeTest.title,
            unitId: activeChallengeTest.unitId,
            unitRange: activeChallengeTest.unitRange,
            difficulty: activeChallengeTest.difficulty,
            scorePoints: Number(data.scorePoints) || 0,
            maxPoints: Number(data.maxPoints) || activeChallengeTest.totalPoints,
            percentage: metrics.percentage,
            toeflBand: metrics.toeflBand,
            needsRetake: metrics.needsRetake,
            retakeMessageTk: metrics.retakeMessageTk,
            overallAdviceTk: String(data.overallAdviceTk || ''),
            weakSections: Array.isArray(data.weakSections) ? data.weakSections : [],
            itemFeedbacks: Array.isArray(data.itemFeedbacks) ? data.itemFeedbacks : [],
            timestamp: Date.now(),
          };
        } catch {
          attempt = gradeChallengeTestOffline(activeChallengeTest, challengeAnswers);
        }
      } else {
        attempt = gradeChallengeTestOffline(activeChallengeTest, challengeAnswers);
      }

      onRecordChallengeAttempt(attempt);
      onRecordTopicStat(
        `unit-${activeChallengeTest.unitId}`,
        `${challengeUnit.unitRange}: ${challengeUnit.titleEn}`,
        'grammar',
        attempt.scorePoints,
        Math.max(1, attempt.maxPoints)
      );
      if (onRecordMistakes) {
        const promptByItemId = new Map<string, string>();
        for (const sec of activeChallengeTest.sections) {
          for (const it of sec.items) {
            promptByItemId.set(it.id, `${sec.code}) ${it.prompt}`);
          }
        }
        const now = Date.now();
        const wrongItems: MistakeRecord[] = attempt.itemFeedbacks
          .filter((fb) => !fb.isCorrect)
          .map((fb, idx) => ({
            id: `m-chal-${now}-${idx}-${fb.itemId}`,
            skill: 'grammar',
            topic: `${activeChallengeTest.unitRange} · ${activeChallengeTest.difficulty}`,
            itemPrompt: promptByItemId.get(fb.itemId) || activeChallengeTest.title,
            userAnswer: fb.userAnswer || '—',
            expectedAnswer: fb.correctedAnswer,
            explanation: fb.explanationTk,
            timestamp: now,
          }));
        if (wrongItems.length > 0) onRecordMistakes(wrongItems);
      }
      setActiveAttemptResult(attempt);
    } finally {
      setIsGradingChallenge(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Header & Sub-tab Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.grammar.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.grammar.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#131924] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('units')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'units'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.grammar.unitsTab}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('challenges')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'challenges'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.grammar.challengesTab}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('exams')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'exams'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.grammar.examsTab}
          </button>
        </div>
      </div>

      {/* Compact CEFR & TOEFL 5.0+ Notification Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Award className="h-6 w-6 text-emerald-500 shrink-0" />
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.grammar.verifiedLevelPrefix}
              </p>
              <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                CEFR {grammarProgress.estimatedLevel}
                {toeflSummary.bestBand > 0 && (
                  <span className="ml-2 text-sm font-mono text-emerald-600 dark:text-emerald-400">
                    · {t.grammar.highestToeflPrefix} {toeflSummary.bestBand.toFixed(1)}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <div>
              <span className="text-slate-500 dark:text-slate-400">A1: </span>
              <strong className="font-mono">{readiness.doneA1}/{readiness.unitsA1Count}</strong>
              <span className="mx-1.5">·</span>
              <strong className="font-mono">{readiness.knownA1}/{readiness.totalA1}</strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">A2: </span>
              <strong className="font-mono">{readiness.doneA2}/{readiness.unitsA2Count}</strong>
              <span className="mx-1.5">·</span>
              <strong className="font-mono">{readiness.knownA2}/{readiness.totalA2}</strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">B1: </span>
              <strong className="font-mono">{readiness.doneB1}/{readiness.unitsB1Count}</strong>
              <span className="mx-1.5">·</span>
              <strong className="font-mono">{readiness.knownB1}/{readiness.totalB1}</strong>
            </div>
          </div>
        </div>

        {/* TOEFL 5.0+ Notification Bar */}
        {toeflSummary.pendingRetakes.length > 0 ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {t.grammar.retakeWarningTitle} ({toeflSummary.pendingRetakes.length})
                </p>
                <p className="text-xs opacity-90 mt-0.5">
                  {toeflSummary.pendingRetakes
                    .map((a) => `${a.unitRange} (${a.difficulty}: ${a.percentage}%)`)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const first = toeflSummary.pendingRetakes[0];
                handleOpenChallengesForUnit(first.unitId, first.difficulty);
              }}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
            >
              {t.grammar.retakeBtn}
            </button>
          </div>
        ) : challengeAttempts.length > 0 ? (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>
              {t.grammar.passedNoticeTitle} ({toeflSummary.bestBand.toFixed(1)} / 6.0)
            </span>
          </div>
        ) : null}

        {/* Adaptive Topic Mastery Breakdown & Recommended Path */}
        {(() => {
          const grammarTopics = Object.values(topicStats)
            .filter((r) => r.category === 'grammar' && r.totalCount > 0)
            .map((r) => ({
              ...r,
              pct: Math.round((r.correctCount / r.totalCount) * 100),
            }))
            .sort((a, b) => a.pct - b.pct);
          if (!grammarTopics.length) return null;
          const weakChain = grammarTopics.filter((x) => x.pct < 80).slice(0, 3);
          return (
            <div className="border-t border-slate-200 pt-4 space-y-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {loc(
                      'Şahsy grammatika seljermesi (Temalar boýunça takyklyk)',
                      'Анализ освоения тем грамматики',
                      'Adaptive Grammar Topic Mastery'
                    )}
                  </p>
                  {weakChain.length > 0 && (
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                      {loc('Maslahat berilýän nobat:', 'Рекомендуемый маршрут:', 'Recommended path:')}{' '}
                      <strong>{weakChain.map((w) => w.topicName).join(' → ')}</strong>
                    </p>
                  )}
                </div>
                {weakChain[0]?.topicKey.startsWith('unit-') && (
                  <button
                    type="button"
                    onClick={() => {
                      const uId = weakChain[0].topicKey.replace('unit-', '');
                      setSelectedUnitId(uId);
                      setSubTab('units');
                    }}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    {loc('Iň gowşak temany aç', 'Перейти к слабой теме', 'Jump to Weakest Topic')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {grammarTopics.slice(0, 8).map((rec) => (
                  <div
                    key={rec.topicKey}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 dark:border-slate-800 dark:bg-[#0B0F17]/70"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {rec.topicName}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          rec.pct < 70
                            ? 'text-rose-600 dark:text-rose-400'
                            : rec.pct < 85
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {rec.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={
                          rec.pct < 70
                            ? 'h-full bg-rose-500'
                            : rec.pct < 85
                            ? 'h-full bg-amber-500'
                            : 'h-full bg-emerald-500'
                        }
                        style={{ width: `${rec.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* TAB 1: BOOK GRAMMAR UNITS */}
      {subTab === 'units' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Units List */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
            <div className="border-b border-slate-200 p-3.5 dark:border-slate-800">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
                {(['ALL', 'A1', 'A2', 'B1'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      levelFilter === lvl
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lvl === 'ALL' ? t.grammar.allLevels : lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[260px] lg:max-h-[600px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800/80">
              {filteredUnits.map((unit) => {
                const selected = activeUnit.id === unit.id;
                const done = grammarProgress.completedUnits.includes(unit.id);
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => {
                      setSelectedUnitId(unit.id);
                      setUnitNotice(null);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      selected
                        ? 'bg-emerald-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1A2232]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {unit.level} · {unit.unitRange}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {unit.titleEn}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                        {unit.titleTk}
                      </p>
                    </div>
                    {done && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Unit Lesson & Practice */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Essential Grammar in Use · {activeUnit.unitRange} · {activeUnit.level}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
                  {activeUnit.titleEn}
                </h2>
                <p className="mt-0.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  {activeUnit.titleTk}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onToggleUnitComplete(activeUnit.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isUnitCompleted
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isUnitCompleted ? t.grammar.learnedBadge : t.grammar.markLearned}</span>
              </button>
            </div>

            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {activeUnit.summaryTk}
            </p>

            {/* Formula */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#0B0F17]">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t.grammar.formulaLabel}
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-sky-700 dark:text-sky-300">
                {activeUnit.formula}
              </p>
            </div>

            {/* Key Rules */}
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                {t.grammar.rulesLabel}
              </h3>
              <ul className="space-y-1.5 list-disc pl-5 text-sm text-slate-700 dark:text-slate-300">
                {activeUnit.rulesTk.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>

            {/* Examples with Speech */}
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                {t.grammar.examplesLabel}
              </h3>
              <div className="space-y-2.5">
                {activeUnit.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {ex.en}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {ex.tk}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakEnglish(ex.en, { rate: 0.9 })}
                      aria-label={t.vocab.listen}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive Unit Practice */}
            <div className="border-t border-slate-200 pt-5 space-y-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.grammar.exercisesHeading} ({combinedUnitPractice.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenChallengesForUnit(activeUnit.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                  >
                    <span>{t.grammar.goToChallengesBtn}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingUnitQs}
                    onClick={() => void handleGenerateUnitPractice()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
                  >
                    {isGeneratingUnitQs ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>{t.grammar.generateExtraBtn}</span>
                  </button>
                </div>
              </div>

              {unitNotice && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">{unitNotice}</p>
              )}

              <div className="space-y-4">
                {combinedUnitPractice.map((q, idx) => {
                  const userVal = unitAnswers[q.id] ?? '';
                  const isChecked = Boolean(unitChecked[q.id]);
                  const isOk =
                    isChecked &&
                    q.expectedAnswers.some(
                      (exp) => exp.trim().toLowerCase() === userVal.trim().toLowerCase()
                    );
                  const checkUnitExercise = (valOverride?: string) => {
                    const finalVal = valOverride !== undefined ? valOverride : userVal;
                    const ok = q.expectedAnswers.some(
                      (exp) => exp.trim().toLowerCase() === finalVal.trim().toLowerCase()
                    );
                    setUnitChecked((p) => ({ ...p, [q.id]: true }));
                    onRecordTopicStat(
                      `unit-${activeUnit.id}`,
                      `${activeUnit.unitRange}: ${activeUnit.titleEn}`,
                      'grammar',
                      ok ? 1 : 0,
                      1
                    );
                    if (!ok && onRecordMistakes) {
                      onRecordMistakes([
                        {
                          id: `m-unit-${Date.now()}-${q.id}`,
                          skill: 'grammar',
                          topic: `${activeUnit.unitRange}: ${activeUnit.titleEn}`,
                          itemPrompt: q.englishTemplate
                            ? `${q.promptTk} — ${q.englishTemplate}`
                            : q.promptTk,
                          userAnswer: finalVal.trim() || '—',
                          expectedAnswer: q.expectedAnswers[0] || '',
                          explanation: q.explanationTk,
                          timestamp: Date.now(),
                        },
                      ]);
                    }
                  };
                  return (
                    <div
                      key={q.id}
                      className="rounded-lg border border-slate-200 p-4 space-y-3 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            #{idx + 1} · {q.unitRef}
                          </p>
                          <p className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                            {q.promptTk}
                          </p>
                          <p className="mt-1 font-mono text-sm text-slate-900 dark:text-slate-100">
                            {q.englishTemplate}
                          </p>
                        </div>
                      </div>

                      {q.options ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {q.options.map((opt) => {
                            const selected = userVal === opt;
                            const isTrue = q.expectedAnswers.includes(opt);
                            let cls =
                              'border-slate-200 bg-slate-50 hover:border-emerald-500/60 dark:border-slate-700 dark:bg-[#0B0F17]';
                            if (isChecked) {
                              if (isTrue) {
                                cls =
                                  'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200';
                              } else if (selected && !isTrue) {
                                cls =
                                  'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200';
                              }
                            } else if (selected) {
                              cls =
                                'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200';
                            }
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setUnitAnswers((p) => ({ ...p, [q.id]: opt }));
                                  checkUnitExercise(opt);
                                }}
                                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${cls}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={userVal}
                            onChange={(e) =>
                              setUnitAnswers((p) => ({ ...p, [q.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && userVal.trim()) {
                                checkUnitExercise();
                              }
                            }}
                            placeholder={t.grammar.answerPlaceholder}
                            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-base sm:text-sm dark:border-slate-700 dark:bg-[#0B0F17]"
                          />
                          <button
                            type="button"
                            onClick={() => checkUnitExercise()}
                            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                          >
                            {t.grammar.checkBtn}
                          </button>
                        </div>
                      )}

                      {isChecked && (
                        <div
                          className={`rounded-md p-3 text-xs space-y-1 ${
                            isOk
                              ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          <p className="font-semibold">
                            {isOk
                              ? t.grammar.correctLabel
                              : `${t.grammar.wrongLabel} ${q.expectedAnswers[0]}`}
                          </p>
                          <p className="text-slate-700 dark:text-slate-300">
                            {q.explanationTk}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TIERED CHALLENGE TESTS (BEGINNER -> ADVANCED / TOEFL 5.0+) */}
      {subTab === 'challenges' && (
        <div className="space-y-6">
          {/* Unit & Difficulty Selector Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-5 space-y-1.5">
                <label
                  htmlFor="challenge-unit-select"
                  className="block text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  {lang === 'ru'
                    ? 'Выберите раздел книги (Essential Grammar in Use)'
                    : lang === 'en'
                    ? 'Select book unit (Essential Grammar in Use)'
                    : 'Kitap bölümini saýlaň (Essential Grammar in Use)'}
                </label>
                <select
                  id="challenge-unit-select"
                  value={challengeUnit.id}
                  onChange={(e) => {
                    setChallengeUnitId(e.target.value);
                    setActiveAttemptResult(null);
                    setChallengeAnswers({});
                    setChallengeNotice(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                >
                  {GRAMMAR_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitRange} ({u.level}) — {u.titleEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-7 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {lang === 'en' ? challengeUnit.titleEn : challengeUnit.titleTk}
                  </span>
                  <p className="mt-0.5">
                    {lang === 'ru'
                      ? '6 уровней сложности (A–F) для этого раздела — новые сгенерированные тесты не повторяются.'
                      : lang === 'en'
                      ? '6 difficulty levels with sections A–F — every generated variant contains fresh non-repeating questions.'
                      : 'Bu bölüm üçin 6 derejeli köp bölümli (A–F) synaglar — her döredilen täze wariant öňkülerden gaýtalanmaýar.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isGeneratingChallenge}
                  onClick={() => void handleGenerateChallengeTest()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                >
                  {isGeneratingChallenge ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  <span>
                    {lang === 'ru'
                      ? 'Создать новый тест (AI)'
                      : lang === 'en'
                      ? 'Generate Fresh Test (AI)'
                      : 'Täze gaýtalanmaýan synag döret (AI)'}
                  </span>
                </button>
              </div>
            </div>

            {/* 6 Difficulty Selector Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {GRAMMAR_DIFFICULTIES.map((diff) => {
                const selected = challengeDifficulty === diff;
                const meta = DIFFICULTY_META[diff];
                const testsCount = challengeTests.filter(
                  (t) => t.unitId === challengeUnit.id && t.difficulty === diff
                ).length;
                const unitDiffAttempts = challengeAttempts
                  .filter(
                    (a) => a.unitId === challengeUnit.id && a.difficulty === diff
                  )
                  .sort((a, b) => b.timestamp - a.timestamp);
                const latestAttempt = unitDiffAttempts[0];

                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => {
                      setChallengeDifficulty(diff);
                      setActiveAttemptResult(null);
                      setChallengeAnswers({});
                      setChallengeNotice(null);
                    }}
                    className={`rounded-lg border p-3 text-left transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40'
                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B0F17]/70 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                        {meta.cefr}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {testsCount}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {diff}
                    </p>
                    {latestAttempt ? (
                      <p
                        className={`text-[11px] font-semibold tabular-nums ${
                          latestAttempt.needsRetake
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {latestAttempt.percentage}% ·{' '}
                        {latestAttempt.needsRetake
                          ? t.stats.retakeLabel
                          : t.stats.passedLabel}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {t.stats.notTakenLabel}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Available Tests Selector for (unit, difficulty) */}
            {matchingChallenges.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                  {lang === 'ru' ? 'Доступные тесты:' : lang === 'en' ? 'Available tests:' : 'Elýeterli synaglar:'}
                </span>
                {matchingChallenges.map((testItem) => {
                  const isSel = activeChallengeTest?.id === testItem.id;
                  const att = challengeAttempts
                    .filter((a) => a.testId === testItem.id)
                    .sort((a, b) => b.timestamp - a.timestamp)[0];
                  return (
                    <button
                      key={testItem.id}
                      type="button"
                      onClick={() => {
                        setSelectedChallengeId(testItem.id);
                        setChallengeAnswers({});
                        setActiveAttemptResult(null);
                      }}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        isSel
                          ? 'border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200'
                      }`}
                    >
                      <span>Test №{testItem.testNumber}</span>
                      <span className="font-mono text-[11px] opacity-80">
                        ({testItem.totalPoints} pts)
                      </span>
                      {att && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                            isSel
                              ? 'bg-black/20 text-white dark:text-slate-950'
                              : att.needsRetake
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {att.percentage}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {challengeNotice && (
              <div
                className={`rounded-lg border px-4 py-2.5 text-xs ${
                  challengeNotice.type === 'error'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                }`}
              >
                {challengeNotice.text}
              </div>
            )}
          </div>

          {/* Active Challenge Test or Empty State */}
          {!activeChallengeTest ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-4 dark:border-slate-800 dark:bg-[#131924]">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {challengeUnit.unitRange} · {challengeDifficulty}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
                {lang === 'ru'
                  ? 'Нажмите кнопку ниже, чтобы сгенерировать новый тест формата A–F для подготовки к TOEFL.'
                  : lang === 'en'
                  ? 'Click below to generate a fresh A–F TOEFL challenge test for this unit and level.'
                  : 'Aşakdaky düwmä basyp AI arkaly täze 6 bölümli (A–F) TOEFL taýýarlyk synagyny şobada döredip bilersiňiz.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isGeneratingChallenge}
                  onClick={() => void handleGenerateChallengeTest()}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                >
                  {isGeneratingChallenge ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{challengeDifficulty} Test №1</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenChallengesForUnit('u-1-2', 'Advanced')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Units 1–2 Advanced (42 pts)
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenChallengesForUnit('u-1-2', 'Beginner')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Units 1–2 Beginner
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenChallengesForUnit('u-15-20', 'Intermediate')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Units 15–20 Intermediate
                </button>
              </div>
            </div>
          ) : activeAttemptResult ? (
            /* GRADED CHALLENGE RESULT VIEW */
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                <div>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {activeAttemptResult.unitRange} · {activeAttemptResult.difficulty} · {t.games.resultLabel}
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {activeAttemptResult.scorePoints} / {activeAttemptResult.maxPoints} (
                    {activeAttemptResult.percentage}%) · TOEFL Band:{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {activeAttemptResult.toeflBand.toFixed(1)} / 6.0
                    </span>
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAttemptResult(null);
                      setChallengeAnswers({});
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.grammar.retakeBtn.replace(' →', '')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingChallenge}
                    onClick={() => void handleGenerateChallengeTest()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ru' ? 'Новый вариант' : lang === 'en' ? 'New Variant' : 'Täze gaýtalanmaýan wariant döret'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Explicit Retake / Passed Notification */}
              <div
                className={`rounded-lg border p-4 flex items-start gap-3 ${
                  activeAttemptResult.needsRetake
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                }`}
              >
                {activeAttemptResult.needsRetake ? (
                  <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-sm">
                  <p className="font-bold">
                    {activeAttemptResult.needsRetake
                      ? 'Bildiriş: Synagdan täzeden geçmeli'
                      : 'Bildiriş: Synag üstünlikli geçdi (Täzeden geçmek hökman däl)'}
                  </p>
                  <p>{activeAttemptResult.retakeMessageTk}</p>
                  {activeAttemptResult.overallAdviceTk && (
                    <p className="text-xs opacity-90 pt-1">
                      Mugallym maslahaty: {activeAttemptResult.overallAdviceTk}
                    </p>
                  )}
                </div>
              </div>

              {activeAttemptResult.weakSections.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B0F17]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Kynçylyk çekilen bölümler:{' '}
                  </span>
                  <span className="text-amber-700 dark:text-amber-300 font-medium">
                    {activeAttemptResult.weakSections.join(' · ')}
                  </span>
                </div>
              )}

              {/* Item-by-item Section Feedback */}
              <div className="space-y-6">
                {activeChallengeTest.sections.map((sec) => (
                  <div key={sec.code} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {sec.code}) {sec.title}
                      </h3>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {sec.totalPoints} bal
                      </span>
                    </div>

                    <div className="space-y-3">
                      {sec.items.map((item, idx) => {
                        const fb = activeAttemptResult.itemFeedbacks.find(
                          (f) => f.itemId === item.id
                        );
                        const ok = fb?.isCorrect ?? false;
                        return (
                          <div
                            key={item.id}
                            className={`rounded-lg border p-4 space-y-2 ${
                              ok
                                ? 'border-emerald-500/30 bg-emerald-500/5'
                                : 'border-rose-500/30 bg-rose-500/5'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                <span className="font-mono text-xs text-slate-500 mr-2">
                                  {idx + 1}.
                                </span>
                                {item.prompt}
                              </p>
                              <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                                {fb?.earnedPoints ?? 0} / {item.points} bal
                              </span>
                            </div>

                            <div className="text-xs space-y-1">
                              <p className="text-slate-700 dark:text-slate-300">
                                Siziň jogabyňyz:{' '}
                                <strong
                                  className={
                                    ok
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : 'text-rose-700 dark:text-rose-300'
                                  }
                                >
                                  {fb?.userAnswer || '—'}
                                </strong>
                              </p>
                              {!ok && (
                                <p className="text-slate-700 dark:text-slate-300">
                                  Dogry jogap:{' '}
                                  <strong className="text-emerald-700 dark:text-emerald-300">
                                    {fb?.correctedAnswer || item.expectedAnswers[0]}
                                  </strong>
                                </p>
                              )}
                              <p className="text-slate-600 dark:text-slate-400 flex items-start gap-1.5 pt-0.5">
                                <BookOpen className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>{fb?.explanationTk || item.explanationTk}</span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* ACTIVE MULTI-SECTION CHALLENGE TEST PAPER */
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
              <div className="border-b border-slate-200 pb-5 space-y-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                    {activeChallengeTest.cefrLabel} · {activeChallengeTest.unitRange}
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    Jemi: {activeChallengeTest.totalPoints} bal
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
                  {activeChallengeTest.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {activeChallengeTest.introTk}
                </p>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    Düzgünler:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {activeChallengeTest.rulesTk.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Sections A - F */}
              <div className="space-y-8">
                {activeChallengeTest.sections.map((sec) => (
                  <div key={sec.code} className="space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {sec.code}) {sec.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {sec.instructionsTk}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {sec.totalPoints} bal
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {sec.items.map((item, idx) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0F17]/50"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              <span className="font-mono text-xs text-slate-500 mr-2">
                                {idx + 1}.
                              </span>
                              {item.prompt}
                            </p>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                              {item.points} bal
                            </span>
                          </div>
                          {item.subPromptTk && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {item.subPromptTk}
                            </p>
                          )}
                          <input
                            type="text"
                            value={challengeAnswers[item.id] ?? ''}
                            onChange={(e) =>
                              setChallengeAnswers((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder={t.grammar.answerPlaceholder}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Submit Footer */}
              {(() => {
                const totalItems = activeChallengeTest.sections.reduce(
                  (s, sec) => s + sec.items.length,
                  0
                );
                const answeredItems = activeChallengeTest.sections.reduce(
                  (s, sec) =>
                    s +
                    sec.items.filter((it) => (challengeAnswers[it.id] ?? '').trim().length > 0)
                      .length,
                  0
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {answeredItems} / {totalItems}
                    </span>

                    <button
                      type="button"
                      disabled={isGradingChallenge || answeredItems === 0}
                      onClick={() => void handleSubmitChallengeTest()}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                    >
                      {isGradingChallenge ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{t.games.checkingBtn}</span>
                        </>
                      ) : (
                        <span>
                          {lang === 'ru'
                            ? 'Проверить ответы и балл TOEFL'
                            : lang === 'en'
                            ? 'Grade Answers & Show TOEFL Score'
                            : 'Jogaplary barla we TOEFL bahasyny gör'}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Per-Difficulty Statistics Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              {t.stats.grammarToeflTitle}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {toeflSummary.byDifficulty.map((row) => (
                <div
                  key={row.difficulty}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B0F17]/70"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {row.difficulty}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {row.count > 0
                      ? `${row.avgPct}% · max ${row.bestPct}%`
                      : t.stats.notTakenLabel}
                  </p>
                  {row.bestBand > 0 && (
                    <p className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                      TOEFL {row.bestBand.toFixed(1)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CEFR LEVEL PROMOTION & PLACEMENT EXAMS */}
      {subTab === 'exams' && (
        <div className="space-y-6">
          {!activeExam ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {CEFR_LEVEL_EXAMS.map((spec) => {
                const prev = grammarProgress.levelResults[spec.id];
                return (
                  <div
                    key={spec.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4 dark:border-slate-800 dark:bg-[#131924]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{spec.targetBadge}</span>
                        <span className="font-mono tabular-nums">
                          {spec.passScorePct}%
                        </span>
                      </div>
                      <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                        {spec.title}
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        {spec.subtitle}
                      </p>

                      {prev && (
                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-[#0B0F17]">
                          <p
                            className={`font-semibold ${
                              prev.passed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {prev.score}/{prev.total} (
                            {Math.round((prev.score / Math.max(1, prev.total)) * 100)}%) —{' '}
                            {prev.passed ? t.stats.passedLabel : t.stats.retakeLabel}
                          </p>
                          {prev.weakUnits.length > 0 && (
                            <p className="mt-1 text-slate-500 dark:text-slate-400">
                              {prev.weakUnits.join(', ')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => startExam(spec)}
                      className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                    >
                      {prev ? t.grammar.retakeBtn.replace(' →', '') : t.games.startBtn.replace(' →', '')}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : examFinished ? (
            <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
              {(() => {
                let score = 0;
                const weak: string[] = [];
                const rows = activeExam.questions.map((q) => {
                  const picked = examChoices[q.id] ?? '—';
                  const ok = q.expectedAnswers.some(
                    (exp) => exp.trim().toLowerCase() === picked.trim().toLowerCase()
                  );
                  if (ok) score++;
                  else if (!weak.includes(q.unitRef)) weak.push(q.unitRef);
                  return { q, picked, ok };
                });
                const pct = Math.round((score / Math.max(1, activeExam.questions.length)) * 100);
                const passed = pct >= activeExam.passScorePct;

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {activeExam.title} · {t.games.resultLabel}
                        </p>
                        <h2 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                          {score} / {activeExam.questions.length} ({pct}%) —{' '}
                          <span
                            className={
                              passed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {passed ? t.stats.passedLabel : t.stats.retakeLabel}
                          </span>
                        </h2>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startExam(activeExam)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{t.grammar.retakeBtn.replace(' →', '')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveExam(null)}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          {t.topbar.close}
                        </button>
                      </div>
                    </div>

                    {weak.length > 0 && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-100">
                        <p className="font-mono text-xs">{weak.join(' · ')}</p>
                      </div>
                    )}

                    <div className="space-y-3">
                      {rows.map(({ q, picked, ok }, idx) => (
                        <div
                          key={q.id}
                          className="rounded-lg border border-slate-200 p-4 space-y-2 dark:border-slate-800"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t.games.questionCounter} {idx + 1} · {q.unitRef}
                              </p>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {q.englishTemplate}
                              </p>
                            </div>
                            {ok ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : (
                              <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {t.games.yourAnswer}: <strong>{picked}</strong> · {t.games.correctAnswer}:{' '}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              {q.expectedAnswers[0]}
                            </strong>
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                            <BookOpen className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>{q.explanationTk}</span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeExam.title}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 mt-0.5">
                    {t.games.questionCounter} {examIdx + 1} / {activeExam.questions.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveExam(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                >
                  {t.topbar.close}
                </button>
              </div>

              {(() => {
                const q = activeExam.questions[examIdx];
                const picked = examChoices[q.id] ?? '';
                const isLast = examIdx + 1 >= activeExam.questions.length;
                return (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {q.unitRef}
                      </p>
                      <h2 className="mt-1 text-base font-medium text-slate-700 dark:text-slate-300">
                        {q.promptTk}
                      </h2>
                      <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-base font-semibold text-slate-900 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-100">
                        {q.englishTemplate}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(q.options ?? []).map((opt) => {
                        const selected = picked === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleSelectExamAnswer(q.id, opt)}
                            className={`rounded-lg border p-3.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                              selected
                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                                : 'border-slate-200 bg-slate-50 hover:border-emerald-500/50 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-200'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        disabled={examIdx === 0}
                        onClick={() => setExamIdx((i) => Math.max(0, i - 1))}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        ←
                      </button>

                      {!isLast ? (
                        <button
                          type="button"
                          disabled={!picked}
                          onClick={() => setExamIdx((i) => i + 1)}
                          className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                        >
                          →
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!picked}
                          onClick={handleFinishExam}
                          className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                        >
                          {t.games.seeResultsEnter.replace(' (Enter)', '')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
