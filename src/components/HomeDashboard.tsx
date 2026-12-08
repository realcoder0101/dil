import React, { useMemo } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Flame,
  GraduationCap,
  Play,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  AdaptiveState,
  AppLanguage,
  CefrExamAttempt,
  DailyTasksState,
  GrammarChallengeAttempt,
  GrammarProgressData,
  MistakeRecord,
  ReadingSpeedRecord,
  StudyTimeData,
  TabId,
  ToeflAttemptRecord,
  TopicStatRecord,
  VocabWord,
  WritingSubmission,
} from '../types';
import {
  buildAdaptiveRecommendation,
  computeLearningOutcomes,
  computeToeflEstimate,
  evaluateAchievements,
} from '../utils/adaptiveEngine';
import { formatDuration } from '../i18n/translations';
import { toLocalDateKey } from '../utils/storage';

interface HomeDashboardProps {
  lang: AppLanguage;
  words: VocabWord[];
  topicStats: Record<string, TopicStatRecord>;
  mistakes: MistakeRecord[];
  dailyTasks: DailyTasksState;
  grammarProgress: GrammarProgressData;
  studyTime: StudyTimeData;
  writingSubmissions: WritingSubmission[];
  cefrExamAttempts: CefrExamAttempt[];
  challengeAttempts: GrammarChallengeAttempt[];
  toeflAttempts: ToeflAttemptRecord[];
  readingSpeedLogs: ReadingSpeedRecord[];
  adaptiveState: AdaptiveState;
  onNavigateTab: (tab: TabId) => void;
  onUpdateTargetBand: (band: number) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  lang,
  words,
  topicStats,
  mistakes,
  dailyTasks,
  grammarProgress,
  studyTime,
  writingSubmissions,
  cefrExamAttempts,
  challengeAttempts,
  toeflAttempts,
  readingSpeedLogs,
  adaptiveState,
  onNavigateTab,
  onUpdateTargetBand,
}) => {
  const L = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const adaptive = useMemo(
    () =>
      buildAdaptiveRecommendation({
        words,
        topicStats,
        mistakes,
        dailyTasks,
        grammarProgress,
        toeflAttempts,
      }),
    [words, topicStats, mistakes, dailyTasks, grammarProgress, toeflAttempts]
  );

  const toefl = useMemo(
    () =>
      computeToeflEstimate({
        toeflAttempts,
        topicStats,
        writingSubmissions,
        cefrExamAttempts,
        challengeAttempts,
        targetBand: adaptiveState.targetToeflBand,
      }),
    [
      toeflAttempts,
      topicStats,
      writingSubmissions,
      cefrExamAttempts,
      challengeAttempts,
      adaptiveState.targetToeflBand,
    ]
  );

  const outcomes = useMemo(
    () =>
      computeLearningOutcomes({
        words,
        topicStats,
        writingSubmissions,
        readingSpeedLogs,
        cefrExamAttempts,
      }),
    [words, topicStats, writingSubmissions, readingSpeedLogs, cefrExamAttempts]
  );

  const achievements = useMemo(
    () =>
      evaluateAchievements({
        words,
        adaptiveState,
        toeflAttempts,
        writingSubmissions,
        mistakes,
      }),
    [words, adaptiveState, toeflAttempts, writingSubmissions, mistakes]
  );

  const weekMinutes = useMemo(() => {
    const now = new Date();
    let sec = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      sec += studyTime.dailySeconds[toLocalDateKey(d)] ?? 0;
    }
    return Math.round(sec / 60);
  }, [studyTime]);

  const todaySec = studyTime.dailySeconds[toLocalDateKey(new Date())] ?? 0;
  const continueTarget = adaptiveState.lastActiveTab === 'home' ? 'vocabulary' : adaptiveState.lastActiveTab;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* 1. Welcome Hero + Dominant Continue Learning CTA */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{L('Adaptive Okuw Merkezi', 'Адаптивный учебный центр', 'Adaptive Learning Hub')}</span>
              <span aria-hidden="true">·</span>
              <span>
                {L('Dereje:', 'Уровень:', 'Level:')} <strong className="text-slate-800 dark:text-slate-200">{grammarProgress.estimatedLevel}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                TOEFL {L('Maksat:', 'Цель:', 'Goal:')} <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{toefl.targetBand.toFixed(1)}+</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                {adaptiveState.streakDays} {L('gün', 'дн.', 'd')}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {L(
                'Şu günki şahsy okuw meýilnamaňyz taýýar',
                'Ваш персональный план обучения на сегодня готов',
                'Your personalized study plan for today is ready'
              )}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {L(
                `Indiki maslahat berilýän ýol: ${adaptive.nextPathChain}`,
                `Рекомендуемый маршрут: ${adaptive.nextPathChain}`,
                `Recommended adaptive path: ${adaptive.nextPathChain}`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab(continueTarget)}
              className="inline-flex items-center gap-2.5 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <Play className="h-4 w-4" />
              <span>{L('Okuwy dowam et', 'Продолжить обучение', 'Continue Learning')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab(adaptive.recommendedNextTab)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-[#0E1420] dark:text-slate-100 dark:hover:bg-[#1A2232]"
            >
              <Sparkles className="h-4 w-4 text-sky-500" />
              <span>{L('Indiki sapak', 'Следующий урок', 'Next Smart Step')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Key Daily Focus Strip: Due Words / TOEFL Score / Today & Weekly Progress */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Review Due Words */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {L('SRS Gaýtalama nobaty', 'Очередь повторения SRS', 'Spaced Repetition Queue')}
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {adaptive.dueSrsWordsCount}
              </span>
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {L('söz şu gün gaýtalamaly', 'слов к повторению', 'words due today')}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {L(
                `Sözlük retention: ${outcomes.vocabRetentionPct}%`,
                `Удержание лексики: ${outcomes.vocabRetentionPct}%`,
                `Vocabulary retention: ${outcomes.vocabRetentionPct}%`
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('vocabulary')}
            className="inline-flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#0E1420] dark:text-slate-200 dark:hover:bg-[#1A2232]"
          >
            <span>{L('Sözleri we konteksti gaýtala', 'Повторить слова в контексте', 'Review Due Words & Cards')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* TOEFL 2026 Estimated Score (1–6 scale) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {L('TOEFL 2026 (1–6 şkala)', 'TOEFL 2026 (шкала 1–6)', 'TOEFL 2026 (1–6 scale)')}
              </p>
              <select
                aria-label="TOEFL Target"
                value={toefl.targetBand}
                onChange={(e) => onUpdateTargetBand(Number(e.target.value))}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-mono text-slate-700 dark:border-slate-700 dark:bg-[#0E1420] dark:text-slate-300"
              >
                {[4.0, 4.5, 5.0, 5.5, 6.0].map((b) => (
                  <option key={b} value={b}>
                    {L('Maksat', 'Цель', 'Goal')} {b.toFixed(1)}+
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="font-mono text-3xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {toefl.overallBand.toFixed(1)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {L('Takmynan bal', 'Оценочный балл', 'Estimated Score')} · {toefl.cefrEquivalent}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span>R {toefl.sectionBands.reading.toFixed(1)}</span>
              <span>L {toefl.sectionBands.listening.toFixed(1)}</span>
              <span>S {toefl.sectionBands.speaking.toFixed(1)}</span>
              <span>W {toefl.sectionBands.writing.toFixed(1)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('exams')}
            className="inline-flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#0E1420] dark:text-slate-200 dark:hover:bg-[#1A2232]"
          >
            <span>{L('TOEFL 2026 Simulatora geç', 'Открыть TOEFL 2026 Симулятор', 'Open TOEFL 2026 Simulator')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Weekly Progress & Reading Speed */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {L('Hepdelik ösüş', 'Прогресс за неделю', 'Weekly Progress')}
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {weekMinutes}
              </span>
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {L('min (şu gün:', 'мин (сегодня:', 'min (today:')} {formatDuration(todaySec, lang)})
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {L('7-gün retention:', '7д удержание:', '7d retention:')} {outcomes.retention7dPct}% ·{' '}
              {L('30-gün:', '30д:', '30d:')} {outcomes.retention30dPct}%
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('stats')}
            className="inline-flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#0E1420] dark:text-slate-200 dark:hover:bg-[#1A2232]"
          >
            <span>{L('Doly statistika we ýalňyş seljermesi', 'Подробная статистика и ошибки', 'View Analytics & Error Engine')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3. Two-Column Adaptive Plan & Weak Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Learning Plan */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{L('Şu günki okuw meýilnamasy', 'План обучения на сегодня', "Today's Learning Plan")}</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {adaptive.todayPlan.length} {L('ädim', 'шага', 'steps')}
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {adaptive.todayPlan.map((step, idx) => (
              <div
                key={step.id}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono">0{idx + 1}.</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {step.priority === 'high'
                        ? L('Ileri tutulýan', 'Высокий приоритет', 'High priority')
                        : L('Nobatdaky', 'Рекомендуется', 'Recommended')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {L(step.titleTk, step.titleRu, step.titleEn)}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {L(step.detailTk, step.detailRu, step.detailEn)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(step.tab)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-[#0E1420] dark:text-slate-200 dark:hover:bg-[#1A2232]"
                >
                  {L('Başla', 'Начать', 'Start')}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Weak Areas & AI Recommendation */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-amber-500" />
              <span>{L('Gowşak temalar we ösüş', 'Слабые темы и прогресс', 'Weak Areas & Mastery')}</span>
            </h2>
          </div>

          {adaptive.topicBreakdown.length === 0 ? (
            <div className="py-6 text-sm text-slate-500 dark:text-slate-400 space-y-2">
              <p>
                {L(
                  'Ilkinji testlerden ýa-da oýunlardan geçeniňizde, bu ýerde her tema boýunça göterimler we adaptive maslahat peýda bolar.',
                  'После первых тестов или упражнений здесь появится разбивка по темам и адаптивный маршрут.',
                  'Complete your first quiz or exercise to unlock topic-by-topic mastery percentages and adaptive recommendations.'
                )}
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('grammar')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>{L('Grammatika testinden başla', 'Начать с грамматики', 'Start Grammar Check')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {adaptive.topicBreakdown.slice(0, 5).map((item) => (
                <div key={item.topicKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                      {item.topicName}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        item.pct < 60
                          ? 'text-rose-600 dark:text-rose-400'
                          : item.pct < 80
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {item.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.pct < 60
                          ? 'bg-rose-500'
                          : item.pct < 80
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, item.pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Achievements Row */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-amber-500" />
              <span>{L('Üstünlik nyşanlary', 'Достижения и цели', 'Achievements & Goals')}</span>
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {achievements.map((a) => (
                <span
                  key={a.id}
                  className={
                    a.unlocked
                      ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-600'
                  }
                >
                  {a.unlocked ? '✓' : '○'} {L(a.titleTk, a.titleRu, a.titleEn)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Quick Launch Row for AI Coach Rooms & True Outcomes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('speaking')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-500/60 transition-colors cursor-pointer dark:border-slate-800 dark:bg-[#131924]"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Speaking 2.0</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {L('AI Söhbetdeşlik & Shadowing', 'AI Чат и Shadowing', 'AI Conversation & Shadowing')}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('writing')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-500/60 transition-colors cursor-pointer dark:border-slate-800 dark:bg-[#131924]"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Writing 2.0</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {L('7-basgançakly Esse Seljermesi', '7-этапный разбор эссе', '7-Stage Essay Coach')}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('reader')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-500/60 transition-colors cursor-pointer dark:border-slate-800 dark:bg-[#131924]"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Smart Reading</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {outcomes.avgReadingWpm > 0
              ? `${outcomes.avgReadingWpm} WPM · ${L('Terjimesiz režim', 'Без перевода', 'No-Translation Mode')}`
              : L('WPM we Terjimesiz okamak', 'Скорость WPM и чтение', 'WPM & No-Translation Mode')}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('sync')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-500/60 transition-colors cursor-pointer dark:border-slate-800 dark:bg-[#131924]"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Offline & AI</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <GraduationCap className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>{L('Akylly Paketler & Backup', 'Офлайн-пакеты и Backup', 'Smart Packs & Backup')}</span>
          </p>
        </button>
      </div>
    </section>
  );
};
