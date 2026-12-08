import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  buildDailyTaskCurriculum,
  buildTopicDrillQuestions,
  DailyTaskStage,
} from '../data/dailyTasksCurriculum';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  DailyTasksState,
  GrammarQuestion,
  MistakeRecord,
  TopicStatRecord,
  VocabWord,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import { speakEnglish } from '../utils/speech';
import { normalizeAnswerForOfflineMatch } from '../utils/storage';

interface DailyTasksStudioProps {
  lang: AppLanguage;
  gamePromptLang?: 'tk' | 'ru';
  onChangeGamePromptLang?: (lang: 'tk' | 'ru') => void;
  words: VocabWord[];
  grammarQuestions: GrammarQuestion[];
  dailyTasks: DailyTasksState;
  topicStats: Record<string, TopicStatRecord>;
  isOnline: boolean;
  canUseAi?: boolean;
  onCompleteStage: (
    stage: DailyTaskStage,
    correctCount: number,
    totalCount: number,
    totalStagesToday: number
  ) => void;
  onRecordTopicStat: (
    topicKey: string,
    topicName: string,
    category: 'vocab' | 'grammar' | 'dictation',
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

interface StageEvaluationItem {
  questionId: string;
  prompt: string;
  userAnswer: string;
  expectedAnswer: string;
  isCorrect: boolean;
  explanation: string;
}

export const DailyTasksStudio: React.FC<DailyTasksStudioProps> = ({
  lang,
  gamePromptLang,
  onChangeGamePromptLang,
  words,
  grammarQuestions,
  dailyTasks,
  topicStats,
  isOnline,
  canUseAi,
  onCompleteStage,
  onRecordTopicStat,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const effectivePromptLang: 'tk' | 'ru' = gamePromptLang ?? (lang === 'ru' ? 'ru' : 'tk');

  const [customBonusQuestions, setCustomBonusQuestions] = useState<GrammarQuestion[]>([]);
  const [isGeneratingBonus, setIsGeneratingBonus] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [activeStage, setActiveStage] = useState<{
    stage: DailyTaskStage;
    stageIdx: number;
    isDrill: boolean;
  } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluation, setEvaluation] = useState<{
    scorePct: number;
    correctCount: number;
    totalCount: number;
    passed: boolean;
    items: StageEvaluationItem[];
  } | null>(null);

  const stages = useMemo(
    () =>
      buildDailyTaskCurriculum({
        words,
        grammarQuestions,
        lang,
        gamePromptLang: effectivePromptLang,
        dateKey: dailyTasks.dateKey,
        customBonusQuestions,
      }),
    [words, grammarQuestions, lang, effectivePromptLang, dailyTasks.dateKey, customBonusQuestions]
  );

  const passedCount = stages.filter(
    (s) => dailyTasks.stageProgress[s.id]?.passed
  ).length;

  const sortedTopicStats = useMemo(() => {
    return Object.values(topicStats).sort((a, b) => {
      const pctA = a.totalCount > 0 ? a.correctCount / a.totalCount : 1;
      const pctB = b.totalCount > 0 ? b.correctCount / b.totalCount : 1;
      return pctA - pctB;
    });
  }, [topicStats]);

  const weakTopics = useMemo(() => {
    return sortedTopicStats.filter((rec) => {
      const avgPct = rec.totalCount > 0 ? Math.round((rec.correctCount / rec.totalCount) * 100) : 100;
      return avgPct < 80 || rec.lastPct < 80;
    });
  }, [sortedTopicStats]);

  const handleOpenStage = (stage: DailyTaskStage, stageIdx: number, isDrill = false) => {
    setActiveStage({ stage, stageIdx, isDrill });
    setAnswers({});
    setEvaluation(null);
  };

  const handleDrillWeakTopic = (rec: TopicStatRecord) => {
    const drillStage = buildTopicDrillQuestions({
      topicKey: rec.topicKey,
      topicName: rec.topicName,
      words,
      lang,
      gamePromptLang: effectivePromptLang,
    });
    handleOpenStage(drillStage, -1, true);
  };

  const handleGenerateAiDailyTask = async () => {
    setIsGeneratingBonus(true);
    setGenError(null);
    try {
      const weakTopicNames = weakTopics.slice(0, 2).map((w) => w.topicName).join('; ');
      const res = await apiPostJson('/api/game/generate-grammar', {
        words: words.slice(0, 12).map((w) => ({
          word: w.word,
          tk: w.turkmenTranslation,
        })),
        count: 5,
        unitTopic: weakTopicNames || 'Essential Grammar & Vocabulary Review',
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      const created: GrammarQuestion[] = (data.questions || []).map(
        (q: Omit<GrammarQuestion, 'id'>, idx: number) => ({
          ...q,
          id: `daily-ai-${Date.now()}-${idx}`,
        })
      );
      if (created.length > 0) {
        setCustomBonusQuestions(created);
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Error');
    } finally {
      setIsGeneratingBonus(false);
    }
  };

  const handleSubmitTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStage) return;
    const { stage, isDrill } = activeStage;

    const evaluatedItems: StageEvaluationItem[] = stage.questions.map((q) => {
      const rawUser = (answers[q.id] ?? '').trim();
      const normUser = normalizeAnswerForOfflineMatch(rawUser);
      const isCorrect =
        rawUser.length > 0 &&
        q.expectedAnswers.some(
          (exp) =>
            exp.trim().toLowerCase() === rawUser.toLowerCase() ||
            normalizeAnswerForOfflineMatch(exp) === normUser
        );
      return {
        questionId: q.id,
        prompt: q.englishTemplate ? `${q.prompt} — ${q.englishTemplate}` : q.prompt,
        userAnswer: rawUser || '—',
        expectedAnswer: q.expectedAnswers[0] || '',
        isCorrect,
        explanation: q.explanation,
      };
    });

    const correctCount = evaluatedItems.filter((it) => it.isCorrect).length;
    const totalCount = Math.max(1, evaluatedItems.length);
    const scorePct = Math.round((correctCount / totalCount) * 100);
    const passed = scorePct >= stage.passPct;

    setEvaluation({
      scorePct,
      correctCount,
      totalCount,
      passed,
      items: evaluatedItems,
    });

    if (isDrill) {
      onRecordTopicStat(
        stage.topicKey,
        stage.topicName,
        stage.category,
        correctCount,
        totalCount
      );
    } else {
      onCompleteStage(stage, correctCount, totalCount, stages.length);
    }

    if (onRecordMistakes) {
      const now = Date.now();
      const wrongItems: MistakeRecord[] = evaluatedItems
        .filter((it) => !it.isCorrect)
        .map((it, idx) => ({
          id: `m-task-${now}-${idx}-${it.questionId}`,
          skill: 'tasks',
          topic: stage.topicName,
          itemPrompt: it.prompt,
          userAnswer: it.userAnswer,
          expectedAnswer: it.expectedAnswer,
          explanation: it.explanation,
          timestamp: now,
        }));
      if (wrongItems.length > 0) onRecordMistakes(wrongItems);
    }
  };

  // Interactive Stage Runner View
  if (activeStage) {
    const { stage, stageIdx, isDrill } = activeStage;
    const nextUnlockedStage =
      !isDrill && evaluation?.passed ? stages[stageIdx + 1] : undefined;

    return (
      <section className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveStage(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.tasks.testHeaderBack}</span>
          </button>

          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {isDrill
              ? stage.topicName
              : `${t.tasks.stagePrefix} ${stage.order} / ${stages.length}`}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
              {stage.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {stage.description}
            </p>
          </div>

          {evaluation ? (
            <div className="space-y-6">
              <div
                className={`rounded-xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
                  evaluation.passed
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100'
                }`}
              >
                <div className="flex items-start gap-3">
                  {evaluation.passed ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      {evaluation.passed
                        ? t.tasks.testResultPassedTitle
                        : t.tasks.testResultFailedTitle}
                    </h2>
                    <p className="text-xs sm:text-sm opacity-90 mt-0.5">
                      {evaluation.passed
                        ? t.tasks.testResultPassedDesc
                        : t.tasks.testResultFailedDesc}
                    </p>
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums">
                  <p className="text-2xl font-bold">{evaluation.scorePct}%</p>
                  <p className="text-xs opacity-80">
                    {evaluation.correctCount} / {evaluation.totalCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {nextUnlockedStage && (
                  <button
                    type="button"
                    onClick={() => handleOpenStage(nextUnlockedStage, stageIdx + 1, false)}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                  >
                    <span>{t.tasks.nextUnlockedBtn}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenStage(stage, stageIdx, isDrill)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.tasks.retakeNowBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveStage(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {t.tasks.backToPlanBtn}
                </button>
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                {evaluation.items.map((it, idx) => (
                  <div
                    key={it.questionId}
                    className={`rounded-lg border p-4 space-y-2 ${
                      it.isCorrect
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-rose-500/30 bg-rose-500/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-xs text-slate-500 mr-2">
                          #{idx + 1}
                        </span>
                        {it.prompt}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                          it.isCorrect
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {it.isCorrect ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            <span>{t.games.correct}</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4" />
                            <span>{t.games.wrong}</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded bg-slate-50 px-3 py-2 dark:bg-[#0B0F17]">
                        <span className="text-slate-500">{t.games.yourAnswer}: </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {it.userAnswer}
                        </span>
                      </div>
                      <div className="rounded bg-slate-50 px-3 py-2 dark:bg-[#0B0F17]">
                        <span className="text-slate-500">{t.games.correctAnswer}: </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {it.expectedAnswer}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {it.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitTest} className="space-y-5">
              {stage.questions.map((q, idx) => {
                const val = answers[q.id] ?? '';
                return (
                  <div
                    key={q.id}
                    className="rounded-lg border border-slate-200 p-4 sm:p-5 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {t.tasks.questionPrefix} {idx + 1} / {stage.questions.length} ·{' '}
                          {q.topicName}
                        </p>
                        <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {q.prompt}
                        </p>
                        {q.englishTemplate && (
                          <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100">
                            {q.englishTemplate}
                          </p>
                        )}
                      </div>

                      {q.audioText && (
                        <button
                          type="button"
                          onClick={() => speakEnglish(q.audioText!, { rate: 0.88 })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer shrink-0"
                        >
                          <Volume2 className="h-4 w-4 text-sky-500" />
                          <span>{t.games.listenBtn}</span>
                        </button>
                      )}
                    </div>

                    {q.options && q.options.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {q.options.map((opt) => {
                          const picked = val === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                picked
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                                  : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={val}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder={t.tasks.placeholderAnswer}
                        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base sm:text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                      />
                    )}
                  </div>
                );
              })}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t.tasks.submitTaskTest}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.tasks.title}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {t.tasks.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lang === 'en' && onChangeGamePromptLang && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/5 px-2 py-1 text-xs">
              <span className="text-sky-700 dark:text-sky-300 font-medium">
                {t.games.gamePromptLangLabel}:
              </span>
              {(['tk', 'ru'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeGamePromptLang(code)}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase cursor-pointer ${
                    effectivePromptLang === code
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={isGeneratingBonus}
            onClick={() => void handleGenerateAiDailyTask()}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
          >
            {isGeneratingBonus ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {isGeneratingBonus ? t.tasks.generatingDaily : t.tasks.generateDailyBtn}
            </span>
          </button>
        </div>
      </div>

      {genError && (
        <p className="text-sm text-rose-600 dark:text-rose-400">{genError}</p>
      )}

      {/* 4-Card Daily Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.tasks.todayLabel}
          </p>
          <p className="mt-2 font-mono text-lg font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {dailyTasks.dateKey}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.tasks.stageProgressLabel}
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
            {Math.min(dailyTasks.unlockedStageIndex + 1, stages.length)} / {stages.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.tasks.passedCountLabel}
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {passedCount} / {stages.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            <span>{t.tasks.completedDaysLabel}</span>
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {dailyTasks.completedDaysCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs sm:text-sm text-sky-900 dark:text-sky-200 flex items-center gap-2.5">
        <Target className="h-4 w-4 text-sky-500 shrink-0" />
        <span>{t.tasks.passRuleBanner}</span>
      </div>

      {/* Main Split: Left Sequential Stages + Right Weak Topics Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sequential Daily Stages */}
        <div className="lg:col-span-7 space-y-3.5">
          {stages.map((stage, idx) => {
            const prog = dailyTasks.stageProgress[stage.id];
            const isLocked = idx > dailyTasks.unlockedStageIndex;
            const isPassed = Boolean(prog?.passed);
            const isCurrent = !isLocked && !isPassed;

            const tagLabel =
              stage.category === 'vocab'
                ? t.tasks.vocabTag
                : stage.category === 'grammar'
                ? t.tasks.grammarTag
                : t.tasks.dictationTag;

            return (
              <div
                key={stage.id}
                className={`rounded-xl border p-5 transition-colors ${
                  isLocked
                    ? 'border-slate-200/80 bg-slate-50/70 opacity-75 dark:border-slate-800/80 dark:bg-[#0B0F17]/60'
                    : isPassed
                    ? 'border-emerald-500/40 bg-white dark:bg-[#131924]'
                    : 'border-sky-500/50 bg-white dark:bg-[#131924]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">
                        {t.tasks.stagePrefix} {stage.order} · {tagLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                          <Lock className="h-3 w-3" />
                          <span>{t.tasks.lockedLabel}</span>
                        </span>
                      ) : isPassed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t.tasks.passedLabel}</span>
                        </span>
                      ) : prog && prog.attempts > 0 ? (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {t.tasks.retryNeededLabel} ({prog.lastPct}%)
                        </span>
                      ) : (
                        <span className="font-semibold text-sky-600 dark:text-sky-400">
                          {t.tasks.activeLabel}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                      {stage.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {stage.description}
                    </p>

                    {prog && prog.attempts > 0 && (
                      <p className="pt-1 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {t.tasks.bestScoreLabel}: {prog.bestPct}% · {t.tasks.attemptsLabel}: {prog.attempts}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleOpenStage(stage, idx, false)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isLocked
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500'
                        : isCurrent
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer'
                        : 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>
                      {prog && prog.attempts > 0
                        ? t.tasks.retakeTaskTest
                        : t.tasks.startTaskTest}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Weak Topics & Topic Mastery Analytics */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.tasks.weakTopicsTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t.tasks.weakTopicsSub}
            </p>
          </div>

          {sortedTopicStats.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
              {t.tasks.noWeakTopics}
            </div>
          ) : (
            <div className="max-h-[340px] lg:max-h-[540px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800/80">
              {sortedTopicStats.map((rec) => {
                const avgPct =
                  rec.totalCount > 0
                    ? Math.round((rec.correctCount / rec.totalCount) * 100)
                    : 0;
                const isWeak = avgPct < 80 || rec.lastPct < 80;

                return (
                  <div key={rec.topicKey} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {rec.topicName}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {t.tasks.accuracyLabel}: {avgPct}% ({rec.correctCount}/{rec.totalCount}) ·{' '}
                          {t.tasks.attemptsLabel}: {rec.attempts}
                        </p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold shrink-0 ${
                          isWeak
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {isWeak ? t.tasks.needsAttentionBadge : t.tasks.strongBadge}
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full ${
                          isWeak ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${avgPct}%` }}
                      />
                    </div>

                    {isWeak && (
                      <button
                        type="button"
                        onClick={() => handleDrillWeakTopic(rec)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-200 cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        <span>{t.tasks.drillTopicBtn}</span>
                      </button>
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
