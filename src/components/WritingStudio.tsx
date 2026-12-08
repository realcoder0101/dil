import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PenTool,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { STARTER_WRITING_PROMPTS } from '../data/skillsCurriculum';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  MistakeRecord,
  TopicStatRecord,
  WritingPrompt,
  WritingSubmission,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';

interface WritingStudioProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  submissions: WritingSubmission[];
  isOnline: boolean;
  canUseAi?: boolean;
  onAddSubmission: (item: WritingSubmission) => void;
  onRecordTopicResult: (
    topicKey: string,
    topicName: string,
    category: TopicStatRecord['category'],
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

function countWords(text: string): number {
  const m = text.trim().match(/[A-Za-z0-9'’-]+/g);
  return m ? m.length : 0;
}

function evaluateOfflineWritingV2(
  prompt: WritingPrompt,
  userText: string,
  feedbackLang: AppLanguage
): Omit<WritingSubmission, 'id' | 'mode' | 'level' | 'promptTitle' | 'userText' | 'createdAt'> {
  const lower = userText.toLowerCase();
  const usedWords = prompt.targetWords.filter((tw) =>
    new RegExp(`\\b${tw.toLowerCase()}`, 'i').test(lower)
  );
  const words = countWords(userText);
  const lenRatio = Math.min(1, words / Math.max(1, prompt.minWords));
  const targetRatio = prompt.targetWords.length
    ? usedWords.length / prompt.targetWords.length
    : 1;
  const hasCapitalStart = /^[A-Z]/.test(userText.trim());
  const hasEndPunct = /[.!?]$/.test(userText.trim());
  const hasLowercaseI = /\bi\b/.test(userText);
  const punctScore = (hasCapitalStart ? 0.5 : 0) + (hasEndPunct ? 0.5 : 0);

  const scorePct = Math.max(
    25,
    Math.min(100, Math.round(lenRatio * 45 + targetRatio * 35 + punctScore * 20))
  );

  let correctedText = userText.trim().replace(/\bi\b/g, 'I');
  if (correctedText && !/^[A-Z]/.test(correctedText)) {
    correctedText = correctedText.charAt(0).toUpperCase() + correctedText.slice(1);
  }
  if (correctedText && !/[.!?]$/.test(correctedText)) {
    correctedText += '.';
  }

  const explanations: Array<{ before: string; after: string; reason: string }> = [];
  if (!hasCapitalStart) {
    explanations.push({
      before: userText.trim().slice(0, 12),
      after: correctedText.slice(0, 12),
      reason:
        feedbackLang === 'ru'
          ? 'Предложение должно начинаться с заглавной буквы.'
          : feedbackLang === 'en'
          ? 'Sentences must begin with a capital letter.'
          : 'Sözlem baş harp bilen başlamalydyr.',
    });
  }
  if (hasLowercaseI) {
    explanations.push({
      before: 'i',
      after: 'I',
      reason:
        feedbackLang === 'ru'
          ? 'Местоимение "I" всегда пишется с заглавной буквы.'
          : feedbackLang === 'en'
          ? 'The pronoun "I" is always capitalized in English.'
          : '"I" (men) çalyşmasy hemişe baş harp bilen ýazylýar.',
    });
  }
  if (!hasEndPunct) {
    explanations.push({
      before: userText.trim().slice(-10),
      after: `${userText.trim().slice(-10)}.`,
      reason:
        feedbackLang === 'ru'
          ? 'Добавьте завершающий знак препинания (. ! ?).'
          : feedbackLang === 'en'
          ? 'End sentences with clear punctuation.'
          : 'Sözlemiň soňunda nokat (. ! ?) goýuň.',
    });
  }

  const betterVocabulary = [
    { original: 'good', upgraded: 'beneficial / effective', example: 'Regular practice is beneficial for retention.' },
    { original: 'very important', upgraded: 'crucial / essential', example: 'Time management is crucial during exams.' },
    { original: 'also', upgraded: 'moreover / furthermore', example: 'Moreover, structured review boosts confidence.' },
  ];

  const coherenceNote =
    feedbackLang === 'ru'
      ? `Использовано слов: ${words}/${prompt.minWords}. Для связности добавляйте слова-связки (However, Therefore, For instance).`
      : feedbackLang === 'en'
      ? `Word count ${words}/${prompt.minWords}. Connect ideas with transitions such as "However", "Therefore", and "For example".`
      : `Söz sany ${words}/${prompt.minWords}. Pikiri baglanyşdyrmak üçin "However", "Therefore", "For example" ýaly baglaýjy sözleri ulanyň.`;

  const feedbackText =
    feedbackLang === 'ru'
      ? `Офлайн-проверка (7 этапов): ${words}/${prompt.minWords} слов, ключевых слов ${usedWords.length}/${prompt.targetWords.length}.`
      : feedbackLang === 'en'
      ? `Offline 7-part review: ${words}/${prompt.minWords} words, ${usedWords.length}/${prompt.targetWords.length} target words.`
      : `Offline 7-basgançakly seljerme: ${words}/${prompt.minWords} söz, maksat sözlerden ${usedWords.length}/${prompt.targetWords.length}.`;

  const practiceDrills = [
    {
      prompt: 'Choose the strongest transition to connect two contrasting ideas: "I studied hard; ___, the passage was challenging."',
      options: ['however', 'because', 'moreover'],
      answer: 'however',
      expectedAnswer: 'however',
      hint: 'Look for contrast',
    },
    {
      prompt: 'Which academic upgrade replaces "very important"?',
      options: ['crucial', 'nice', 'little'],
      answer: 'crucial',
      expectedAnswer: 'crucial',
      hint: 'Academic vocabulary',
    },
  ];

  return {
    targetWordsUsed: usedWords,
    scorePct,
    correctedText,
    feedbackText,
    explanations,
    betterVocabulary,
    coherenceNote,
    improvedVersion: prompt.sampleAnswerEn || correctedText,
    practiceDrills,
  };
}

export const WritingStudio: React.FC<WritingStudioProps> = ({
  lang,
  meaningLang,
  submissions,
  isOnline,
  canUseAi,
  onAddSubmission,
  onRecordTopicResult,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const effectiveLang = meaningLang ?? lang;
  const loc = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const [modeFilter, setModeFilter] = useState<'all' | 'sentence' | 'essay'>('all');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    () => STARTER_WRITING_PROMPTS[0]?.id ?? ''
  );

  const [draft, setDraft] = useState('');
  const [showSample, setShowSample] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<WritingSubmission | null>(null);
  const [compareSubId, setCompareSubId] = useState<string>('');
  const [drillAnswers, setDrillAnswers] = useState<Record<number, string>>({});

  const filteredPrompts = useMemo(() => {
    return STARTER_WRITING_PROMPTS.filter((p) => {
      if (modeFilter !== 'all' && p.mode !== modeFilter) return false;
      if (levelFilter !== 'ALL' && p.level !== levelFilter) return false;
      return true;
    });
  }, [modeFilter, levelFilter]);

  const activePrompt = useMemo(() => {
    return (
      filteredPrompts.find((p) => p.id === selectedPromptId) ||
      filteredPrompts[0] ||
      STARTER_WRITING_PROMPTS[0]
    );
  }, [filteredPrompts, selectedPromptId]);

  const wordCount = useMemo(() => countWords(draft), [draft]);
  const usedTargetWords = useMemo(() => {
    const lower = draft.toLowerCase();
    return activePrompt.targetWords.filter((tw) =>
      new RegExp(`\\b${tw.toLowerCase()}`, 'i').test(lower)
    );
  }, [draft, activePrompt.targetWords]);

  const getLocalizedPromptBody = (p: WritingPrompt) =>
    effectiveLang === 'ru'
      ? p.promptRu
      : effectiveLang === 'en'
      ? p.promptEn
      : p.promptTk;

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setErrorMsg(null);
    setLatestResult(null);
    setDrillAnswers({});

    const now = Date.now();
    const buildFromOffline = (): WritingSubmission => {
      const offlineEval = evaluateOfflineWritingV2(activePrompt, draft, effectiveLang);
      return {
        id: `ws-${now}`,
        mode: activePrompt.mode,
        level: activePrompt.level,
        promptTitle: activePrompt.title,
        userText: draft.trim(),
        createdAt: now,
        ...offlineEval,
      };
    };

    setIsEvaluating(true);
    try {
      const res = await apiPostJson('/api/writing/v2', {
        promptTitle: activePrompt.title,
        promptInstruction: activePrompt.promptEn,
        userText: draft.trim(),
        level: activePrompt.level,
        targetWords: activePrompt.targetWords,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(String(data?.error || 'Error'));

      const scorePct = Math.max(0, Math.min(100, Number(data.scorePct) || 75));
      const rawExplanations = Array.isArray(data.explanations) ? data.explanations : [];
      const explanations = rawExplanations.map((ex: Record<string, unknown>) => ({
        before: String(ex?.before ?? ex?.original ?? ''),
        after: String(ex?.after ?? ex?.corrected ?? ''),
        reason: String(ex?.reason ?? ''),
      }));
      const rawBetterVocab = Array.isArray(data.betterVocabulary) ? data.betterVocabulary : [];
      const betterVocabulary = rawBetterVocab.map((bv: Record<string, unknown>) => ({
        original: String(bv?.original ?? bv?.basic ?? ''),
        upgraded: String(bv?.upgraded ?? bv?.academic ?? ''),
        example: bv?.example ? String(bv.example) : bv?.note ? String(bv.note) : undefined,
      }));
      const rawDrills = Array.isArray(data.practiceDrills)
        ? data.practiceDrills
        : Array.isArray(data.practiceItems)
        ? data.practiceItems
        : [];
      const practiceDrills = rawDrills.map((dr: Record<string, unknown>) => ({
        prompt: String(dr?.prompt ?? ''),
        options: Array.isArray(dr?.options) ? dr.options.map(String) : undefined,
        answer: String(dr?.answer ?? dr?.expectedAnswer ?? ''),
        hint: dr?.hint ? String(dr.hint) : undefined,
      }));

      const sub: WritingSubmission = {
        id: `ws-${now}`,
        mode: activePrompt.mode,
        level: activePrompt.level,
        promptTitle: activePrompt.title,
        userText: draft.trim(),
        targetWordsUsed: usedTargetWords,
        scorePct,
        correctedText: String(data.correctedText || draft.trim()),
        feedbackText: String(data.feedbackText || ''),
        explanations,
        betterVocabulary,
        coherenceNote: data.coherenceNote ? String(data.coherenceNote) : undefined,
        improvedVersion: data.improvedVersion ? String(data.improvedVersion) : undefined,
        practiceDrills,
        createdAt: now,
      };
      setLatestResult(sub);
      onAddSubmission(sub);
      onRecordTopicResult(
        `writing-${activePrompt.level}`,
        `Writing (${activePrompt.level})`,
        'writing',
        scorePct,
        100
      );
      if (scorePct < 85 && onRecordMistakes) {
        onRecordMistakes([
          {
            id: `m-write-${now}`,
            skill: 'writing',
            category: 'grammar',
            topic: `${activePrompt.title} (${activePrompt.level})`,
            itemPrompt: getLocalizedPromptBody(activePrompt),
            userAnswer: draft.trim(),
            expectedAnswer: sub.correctedText,
            explanation: sub.feedbackText,
            timestamp: now,
          },
        ]);
      }
    } catch {
      const fallbackSub = buildFromOffline();
      setLatestResult(fallbackSub);
      onAddSubmission(fallbackSub);
      onRecordTopicResult(
        `writing-${activePrompt.level}`,
        `Writing (${activePrompt.level})`,
        'writing',
        fallbackSub.scorePct,
        100
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const comparedPrevious = useMemo(
    () => submissions.find((s) => s.id === compareSubId) || null,
    [submissions, compareSubId]
  );

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.writing.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.writing.subtitle}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#131924] border border-slate-200 dark:border-slate-800">
          {(['all', 'sentence', 'essay'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                modeFilter === m
                  ? 'bg-white text-emerald-700 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m === 'all'
                ? t.vocab.allLevels
                : m === 'sentence'
                ? t.writing.modeSentence
                : t.writing.modeEssay}
            </button>
          ))}
        </div>
      </div>

      {/* Level filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs font-mono">
        <button
          type="button"
          onClick={() => setLevelFilter('ALL')}
          className={`rounded-md px-2.5 py-1.5 shrink-0 cursor-pointer ${
            levelFilter === 'ALL'
              ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
              : 'bg-white border border-slate-200 text-slate-600 dark:bg-[#131924] dark:border-slate-800 dark:text-slate-400'
          }`}
        >
          {t.vocab.allLevels}
        </button>
        {CEFR_LEVELS.map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevelFilter(lvl)}
            className={`rounded-md px-2.5 py-1.5 shrink-0 cursor-pointer ${
              levelFilter === lvl
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                : 'bg-white border border-slate-200 text-slate-600 dark:bg-[#131924] dark:border-slate-800 dark:text-slate-400'
            }`}
          >
            {lvl}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Prompt Picker */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="max-h-[320px] lg:max-h-[540px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
            {filteredPrompts.map((p) => {
              const selected = activePrompt.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPromptId(p.id);
                    setLatestResult(null);
                    setShowSample(false);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-[#1A2232]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="font-bold text-sky-600 dark:text-sky-400">
                      {p.level}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {p.mode === 'sentence'
                        ? t.writing.modeSentence
                        : t.writing.modeEssay}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {p.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {getLocalizedPromptBody(p)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Active Writing Workspace */}
        <div className="lg:col-span-8 space-y-6">
          <form
            onSubmit={handleEvaluate}
            className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-sky-600 dark:text-sky-400 mb-1">
                  <span>{activePrompt.level}</span>
                  <span>·</span>
                  <span>
                    {activePrompt.mode === 'sentence'
                      ? t.writing.modeSentence
                      : t.writing.modeEssay}
                  </span>
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                  {activePrompt.title}
                </h2>
              </div>
              <PenTool className="h-5 w-5 text-emerald-500 shrink-0" />
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {getLocalizedPromptBody(activePrompt)}
            </p>

            {/* Target Words Tracker */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.writing.targetWordsLabel}:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activePrompt.targetWords.map((tw) => {
                  const isUsed = usedTargetWords.includes(tw);
                  return (
                    <button
                      key={tw}
                      type="button"
                      onClick={() =>
                        setDraft((prev) =>
                          prev.trim() ? `${prev.trimEnd()} ${tw} ` : `${tw} `
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-mono cursor-pointer transition-colors ${
                        isUsed
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-300'
                      }`}
                    >
                      {isUsed && <CheckCircle2 className="h-3 w-3" />}
                      <span>{tw}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              rows={activePrompt.mode === 'essay' ? 7 : 4}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t.writing.draftPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none leading-relaxed dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {t.writing.wordCountLabel}:{' '}
                <strong
                  className={
                    wordCount >= activePrompt.minWords
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  {wordCount}
                </strong>{' '}
                ({t.writing.minWordsLabel}: {activePrompt.minWords})
              </span>

              <button
                type="button"
                onClick={() => setShowSample((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
              >
                {showSample ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>{t.writing.sampleToggle}</span>
              </button>
            </div>

            {showSample && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {activePrompt.sampleAnswerEn}
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{errorMsg}</p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isEvaluating || !draft.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t.writing.checking}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t.writing.checkWritingBtn}</span>
                  </>
                )}
              </button>

              {draft && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft('');
                    setLatestResult(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.writing.clearBtn}</span>
                </button>
              )}
            </div>
          </form>

          {/* 7-Part Writing Assistant 2.0 Feedback */}
          {latestResult && (
            <div className="rounded-xl border border-emerald-500/40 bg-white p-5 sm:p-6 space-y-5 dark:bg-[#131924]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.writing.feedbackHeading} · 2.0
                </h3>
                <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {t.writing.scoreLabel}: {latestResult.scorePct}%
                </span>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {latestResult.feedbackText}
              </p>

              {/* 1 & 2: Original vs Corrected side-by-side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    1. {loc('Asyl tekstiňiz', 'Ваш текст', 'Original Text')}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {latestResult.userText}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400 mb-1">
                    2. {t.writing.correctedHeading}
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    {latestResult.correctedText}
                  </p>
                </div>
              </div>

              {/* 3: Change Explanations */}
              {latestResult.explanations && latestResult.explanations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    3. {loc('Düzediş düşündirişleri', 'Разбор исправлений', 'Why Corrections Were Made')}
                  </p>
                  <div className="space-y-2">
                    {latestResult.explanations.map((ex, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1 dark:border-slate-800 dark:bg-[#0B0F17]"
                      >
                        <div className="font-mono">
                          <span className="line-through text-rose-600 dark:text-rose-400">{ex.before}</span>
                          <span className="mx-2 text-slate-400">→</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">{ex.after}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{ex.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4: Better Academic Vocabulary */}
              {latestResult.betterVocabulary && latestResult.betterVocabulary.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    4. {loc('Has baý akademiki sözler', 'Улучшенная лексика', 'Stronger Vocabulary Upgrades')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {latestResult.betterVocabulary.map((bv, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-[#0B0F17]"
                      >
                        <p className="font-mono">
                          <span className="text-slate-500">{bv.original}</span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <strong className="text-sky-700 dark:text-sky-300">{bv.upgraded}</strong>
                        </p>
                        {bv.example && (
                          <p className="mt-1 text-slate-600 dark:text-slate-400 italic">{bv.example}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5 & 6: Coherence + Improved Version */}
              {(latestResult.coherenceNote || latestResult.improvedVersion) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {latestResult.coherenceNote && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B0F17]">
                      <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        5. {loc('Sözlem baglanyşygy', 'Связность текста', 'Coherence & Flow')}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                        {latestResult.coherenceNote}
                      </p>
                    </div>
                  )}
                  {latestResult.improvedVersion && (
                    <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3.5 text-xs">
                      <p className="font-semibold text-sky-700 dark:text-sky-300 mb-1">
                        6. {loc('Kämilleşdirilen nusga', 'Улучшенная версия', 'Polished Model Version')}
                      </p>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                        {latestResult.improvedVersion}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 7: Targeted Practice Drills */}
              {latestResult.practiceDrills && latestResult.practiceDrills.length > 0 && (
                <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    7. {loc('Ýalňyşlyklara görä goşmaça maşk', 'Мини-практика по ошибкам', 'Targeted Practice Drills')}
                  </p>
                  {latestResult.practiceDrills.map((dr, idx) => {
                    const picked = drillAnswers[idx];
                    const isRight = picked === dr.answer;
                    return (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs dark:border-slate-800 dark:bg-[#0B0F17]"
                      >
                        <p className="font-medium text-slate-900 dark:text-slate-100">{dr.prompt}</p>
                        <div className="flex flex-wrap gap-2">
                          {(dr.options || [dr.answer]).map((opt) => {
                            const selected = picked === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setDrillAnswers((p) => ({ ...p, [idx]: opt } as Record<number, string>))}
                                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono cursor-pointer ${
                                  selected
                                    ? opt === dr.answer
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                      : 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200'
                                }`}
                              >
                                {selected &&
                                  (isRight ? (
                                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <XCircle className="h-3 w-3 text-rose-500" />
                                  ))}
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Recent Submissions + Before/After Comparison */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#131924]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.writing.historyHeading} ({submissions.length})
              </h3>
              {submissions.length > 0 && (
                <select
                  value={compareSubId}
                  onChange={(e) => setCompareSubId(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-[#0B0F17]"
                >
                  <option value="">
                    {loc('Öňki ýazgy bilen deňeşdir...', 'Сравнить с прошлой работой...', 'Compare with past attempt...')}
                  </option>
                  {submissions.slice(0, 12).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.promptTitle} ({s.scorePct}%)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {comparedPrevious && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {comparedPrevious.promptTitle}
                  </span>
                  <span className="text-sky-700 dark:text-sky-300 font-bold">
                    {comparedPrevious.scorePct}%
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <p className="rounded bg-white/80 p-2 text-slate-700 dark:bg-[#0B0F17] dark:text-slate-300">
                    <strong>{loc('Ýazgy:', 'Было:', 'Draft:')}</strong> {comparedPrevious.userText}
                  </p>
                  <p className="rounded bg-white/80 p-2 text-emerald-800 dark:bg-[#0B0F17] dark:text-emerald-300">
                    <strong>{loc('Düzedilen:', 'Исправлено:', 'Corrected:')}</strong> {comparedPrevious.correctedText}
                  </p>
                </div>
              </div>
            )}

            {submissions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.writing.emptyHistory}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {submissions.slice(0, 12).map((sub) => (
                  <div key={sub.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setCompareSubId(sub.id)}
                        className="font-semibold text-slate-800 hover:text-emerald-600 dark:text-slate-200 cursor-pointer text-left"
                      >
                        [{sub.level}] {sub.promptTitle}
                      </button>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {sub.scorePct}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {sub.userText}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
