import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileJson,
  Languages,
  Loader2,
  Upload,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  AnalyzedText,
  AppLanguage,
  DailyTasksState,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarProgressData,
  GrammarQuestion,
  StudyTimeData,
  SyncPreferences,
  TestResultRecord,
  TopicStatRecord,
  VocabWord,
} from '../types';
import { textNeedsMultilang, wordNeedsMultilang } from '../utils/localizeSync';
import {
  buildSyncBundle,
  downloadJsonFile,
  parseAndMergeSyncJson,
} from '../utils/storage';

interface JsonSyncPanelProps {
  lang: AppLanguage;
  isOnline: boolean;
  words: VocabWord[];
  texts: AnalyzedText[];
  grammarQuestions: GrammarQuestion[];
  challengeTests: GrammarChallengeTest[];
  challengeAttempts: GrammarChallengeAttempt[];
  testHistory: TestResultRecord[];
  studyTime: StudyTimeData;
  grammarProgress: GrammarProgressData;
  topicStats: Record<string, TopicStatRecord>;
  dailyTasks: DailyTasksState;
  preferences: SyncPreferences;
  onPrepareAllMultilang: () => Promise<{
    words: VocabWord[];
    texts: AnalyzedText[];
    wordsUpdated: number;
    textsUpdated: number;
  }>;
  onImportComplete: (payload: {
    nextWords: VocabWord[];
    nextTexts: AnalyzedText[];
    nextGrammar: GrammarQuestion[];
    nextChallengeTests: GrammarChallengeTest[];
    nextChallengeAttempts: GrammarChallengeAttempt[];
    importedHistory?: TestResultRecord[];
    importedStudyTime?: StudyTimeData;
    importedGrammarProgress?: GrammarProgressData;
    importedTopicStats?: Record<string, TopicStatRecord>;
    importedDailyTasks?: DailyTasksState;
    importedPreferences?: SyncPreferences;
  }) => void;
}

export const JsonSyncPanel: React.FC<JsonSyncPanelProps> = ({
  lang,
  isOnline,
  words,
  texts,
  grammarQuestions,
  challengeTests,
  challengeAttempts,
  testHistory,
  studyTime,
  grammarProgress,
  topicStats,
  dailyTasks,
  preferences,
  onPrepareAllMultilang,
  onImportComplete,
}) => {
  const t = getT(lang);
  const [pasteInput, setPasteInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [isPreparingAll, setIsPreparingAll] = useState(false);
  const [prepareNotice, setPrepareNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const missingWordsCount = useMemo(
    () => words.filter((w) => wordNeedsMultilang(w)).length,
    [words]
  );
  const missingTextsCount = useMemo(
    () => texts.filter((tx) => textNeedsMultilang(tx)).length,
    [texts]
  );

  const handlePrepareTranslations = async () => {
    if (!isOnline || isPreparingAll) return;
    setIsPreparingAll(true);
    setPrepareNotice(null);
    try {
      const res = await onPrepareAllMultilang();
      if (res.wordsUpdated > 0 || res.textsUpdated > 0) {
        setPrepareNotice(
          lang === 'ru'
            ? `Готово! Обновлены переводы (TK/RU/EN): слов ${res.wordsUpdated}, текстов ${res.textsUpdated}.`
            : lang === 'en'
            ? `Done! Prepared TK/RU/EN translations: ${res.wordsUpdated} words, ${res.textsUpdated} texts.`
            : `Taýýar! 3 dilde (TK/RU/EN) dolduryldy: ${res.wordsUpdated} söz, ${res.textsUpdated} tekst.`
        );
      } else {
        setPrepareNotice(t.sync.multilangReadyBadge);
      }
    } finally {
      setIsPreparingAll(false);
    }
  };

  const handleImportText = (rawJson: string) => {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      setStatusMessage({
        type: 'error',
        text:
          lang === 'ru'
            ? 'Сначала вставьте JSON текст или выберите .json файл.'
            : lang === 'en'
            ? 'Please paste JSON text or select a .json file first.'
            : 'Ilki bilen JSON tekstini goýuň ýa-da .json faýl saýlaň.',
      });
      return;
    }

    try {
      const summary = parseAndMergeSyncJson(
        trimmed,
        words,
        texts,
        grammarQuestions,
        challengeTests,
        challengeAttempts
      );
      onImportComplete({
        nextWords: summary.nextWords,
        nextTexts: summary.nextTexts,
        nextGrammar: summary.nextGrammar,
        nextChallengeTests: summary.nextChallengeTests,
        nextChallengeAttempts: summary.nextChallengeAttempts,
        importedHistory: summary.importedHistory,
        importedStudyTime: summary.importedStudyTime,
        importedGrammarProgress: summary.importedGrammarProgress,
        importedTopicStats: summary.importedTopicStats,
        importedDailyTasks: summary.importedDailyTasks,
        importedPreferences: summary.importedPreferences,
      });
      setPasteInput('');
      const parts: string[] = [];
      if (summary.addedWords > 0)
        parts.push(
          lang === 'ru'
            ? `+${summary.addedWords} слов`
            : lang === 'en'
            ? `+${summary.addedWords} words`
            : `+${summary.addedWords} söz`
        );
      if (summary.updatedWords > 0)
        parts.push(
          lang === 'ru'
            ? `${summary.updatedWords} слов обновлено`
            : lang === 'en'
            ? `${summary.updatedWords} words updated`
            : `${summary.updatedWords} söz täzelendi`
        );
      if (summary.addedTexts > 0)
        parts.push(
          lang === 'ru'
            ? `+${summary.addedTexts} текстов`
            : lang === 'en'
            ? `+${summary.addedTexts} texts`
            : `+${summary.addedTexts} tekst`
        );
      if (summary.updatedTexts > 0)
        parts.push(
          lang === 'ru'
            ? `${summary.updatedTexts} текстов обновлено`
            : lang === 'en'
            ? `${summary.updatedTexts} texts updated`
            : `${summary.updatedTexts} tekst täzelendi`
        );
      if (summary.addedGrammar > 0) parts.push(`+${summary.addedGrammar} grammar`);
      if (summary.addedChallengeTests > 0)
        parts.push(`+${summary.addedChallengeTests} tests`);
      if (summary.addedChallengeAttempts > 0)
        parts.push(`+${summary.addedChallengeAttempts} results`);
      if (summary.addedHistory > 0) parts.push(`+${summary.addedHistory} history`);
      if (summary.importedStudyTime)
        parts.push(lang === 'ru' ? 'таймер учёбы' : lang === 'en' ? 'study timer' : 'okuw wagty');
      if (summary.importedGrammarProgress)
        parts.push(lang === 'ru' ? 'прогресс грамматики' : lang === 'en' ? 'grammar progress' : 'grammatika derejesi');
      if (summary.importedTopicStats)
        parts.push(lang === 'ru' ? 'статистика тем' : lang === 'en' ? 'topic stats' : 'tema statistikasy');
      if (summary.importedDailyTasks)
        parts.push(lang === 'ru' ? 'ежедневные задания' : lang === 'en' ? 'daily tasks' : 'gündelik ýumuşlar');
      if (summary.importedPreferences)
        parts.push(lang === 'ru' ? 'настройки' : lang === 'en' ? 'preferences' : 'sazlamalar');

      const successPrefix =
        lang === 'ru'
          ? 'Успешно добавлено (объединено с существующими данными):'
          : lang === 'en'
          ? 'Successfully imported and merged:'
          : 'Üstünlikli kabul edildi (öňki maglumatlaryň üstüne goşuldy):';
      const noChangesMsg =
        lang === 'ru'
          ? 'Данные уже существуют — дубликаты не добавлены.'
          : lang === 'en'
          ? 'All items already exist — no duplicates added.'
          : 'Maglumatlar eýýäm bar eken — dublikatlar goşulmady.';

      setStatusMessage({
        type: 'success',
        text: parts.length > 0 ? `${successPrefix} ${parts.join(', ')}.` : noChangesMsg,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? `JSON error: ${err.message}`
            : lang === 'ru'
            ? 'Ошибка чтения JSON.'
            : lang === 'en'
            ? 'Failed to parse JSON.'
            : 'JSON okalanda säwlik ýüze çykdy.',
      });
    }
  };

  const handleFile = async (file: File) => {
    try {
      const text = await file.text();
      handleImportText(text);
    } catch {
      setStatusMessage({
        type: 'error',
        text:
          lang === 'ru'
            ? 'Не удалось прочитать файл.'
            : lang === 'en'
            ? 'Could not read the selected file.'
            : 'Faýly okap bolmady.',
      });
    }
  };

  const buildTargetBundle = (
    kind: 'unknown' | 'all-words' | 'all-texts' | 'latest-text' | 'grammar' | 'all',
    overrideWords?: VocabWord[],
    overrideTexts?: AnalyzedText[]
  ) => {
    const wList = overrideWords ?? words;
    const tList = overrideTexts ?? texts;

    if (kind === 'unknown') {
      return buildSyncBundle({
        type: 'words',
        words: wList.filter((w) => w.status === 'unknown'),
      });
    }
    if (kind === 'all-words') {
      return buildSyncBundle({
        type: 'words',
        words: wList,
      });
    }
    if (kind === 'latest-text') {
      return buildSyncBundle({
        type: 'text',
        texts: tList.slice(0, 1),
      });
    }
    if (kind === 'all-texts') {
      return buildSyncBundle({
        type: 'texts',
        texts: tList,
      });
    }
    if (kind === 'grammar') {
      return buildSyncBundle({
        type: 'grammar',
        grammarQuestions,
        challengeTests,
        challengeAttempts,
        grammarProgress,
        topicStats,
      });
    }
    return buildSyncBundle({
      type: 'bundle',
      words: wList,
      texts: tList,
      grammarQuestions,
      challengeTests,
      challengeAttempts,
      testHistory,
      studyTime,
      grammarProgress,
      topicStats,
      dailyTasks,
      preferences,
    });
  };

  const handleCopyBundle = async (
    kind: 'unknown' | 'all-words' | 'all-texts' | 'latest-text' | 'grammar' | 'all',
    label: string
  ) => {
    const bundle = buildTargetBundle(kind);
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedType(label);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      setStatusMessage({
        type: 'error',
        text:
          lang === 'ru'
            ? 'Не удалось скопировать в буфер, скачайте .json файл.'
            : lang === 'en'
            ? 'Clipboard copy failed — try downloading the .json file.'
            : 'Buferä göçürmek başartmady, JSON faýl hökmünde ýüklemegi synap görüň.',
      });
    }
  };

  const handleDownloadBundle = async (
    kind: 'unknown' | 'all-words' | 'all-texts' | 'latest-text' | 'grammar' | 'all'
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    let freshWords = words;
    let freshTexts = texts;

    const needsPrep =
      isOnline &&
      ((kind === 'all' && (missingWordsCount > 0 || missingTextsCount > 0)) ||
        ((kind === 'unknown' || kind === 'all-words') && missingWordsCount > 0) ||
        ((kind === 'all-texts' || kind === 'latest-text') && missingTextsCount > 0));

    if (needsPrep && !isPreparingAll) {
      setIsPreparingAll(true);
      try {
        const res = await onPrepareAllMultilang();
        freshWords = res.words;
        freshTexts = res.texts;
      } catch {
        // proceed with locally enriched bundle
      } finally {
        setIsPreparingAll(false);
      }
    }

    const bundle = buildTargetBundle(kind, freshWords, freshTexts);
    const filenameMap: Record<typeof kind, string> = {
      unknown: `dilci-unknown-words-${today}.json`,
      'all-words': `dilci-all-words-${today}.json`,
      'all-texts': `dilci-reader-all-${today}.json`,
      'latest-text': `dilci-reader-latest-${today}.json`,
      grammar: `dilci-grammar-tests-${today}.json`,
      all: `dilci-full-backup-${today}.json`,
    };
    downloadJsonFile(bundle, filenameMap[kind]);
  };

  const unknownCount = words.filter((w) => w.status === 'unknown').length;
  const totalSentencesCount = texts.reduce((sum, tx) => sum + tx.sentences.length, 0);

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <div className="max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          {t.sync.title}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          {t.sync.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Import / Paste / Drop JSON (Offline Computer Receiver) */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.sync.importTitle}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {t.sync.pasteOrJson}
            </span>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-slate-300 hover:border-emerald-500/70 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1A2232]/60'
            }`}
          >
            <Upload className="h-6 w-6 text-emerald-600 dark:text-emerald-400 mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {t.sync.dropTitle}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.sync.dropSub}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
                e.target.value = '';
              }}
            />
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="json-paste-area"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                {t.sync.pasteLabel}
              </label>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    if (clip) {
                      setPasteInput(clip);
                    }
                  } catch {
                    // Clipboard permission might be denied
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>{t.sync.pasteFromClipboard}</span>
              </button>
            </div>

            <textarea
              id="json-paste-area"
              rows={7}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (pasted.trim().startsWith('{') || pasted.trim().startsWith('[')) {
                  setTimeout(() => {
                    try {
                      JSON.parse(pasted);
                      handleImportText(pasted);
                    } catch {
                      // Leave in box for inspection
                    }
                  }, 50);
                }
              }}
              placeholder={t.sync.pastePlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder:text-slate-600"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t.sync.autoClearHint}
              </span>
              <button
                type="button"
                onClick={() => handleImportText(pasteInput)}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <FileJson className="h-4 w-4" />
                <span>{t.sync.acceptBtn}</span>
              </button>
            </div>
          </div>

          {statusMessage && (
            <div
              role="status"
              className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
                statusMessage.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}
        </div>

        {/* Right: Export JSON */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.sync.exportTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.sync.exportSub}
            </p>
          </div>

          {/* 3-Language (TK/RU/EN) Offline Readiness Strip */}
          <div
            className={`rounded-lg border p-3.5 space-y-2.5 ${
              missingWordsCount === 0 && missingTextsCount === 0
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-sky-500/30 bg-sky-500/10'
            }`}
          >
            <div className="flex items-start gap-2 text-xs">
              {missingWordsCount === 0 && missingTextsCount === 0 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <Languages className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {missingWordsCount === 0 && missingTextsCount === 0
                    ? t.sync.multilangReadyBadge
                    : `${t.sync.multilangMissingHint} ${missingWordsCount} · ${missingTextsCount}`}
                </p>
                {prepareNotice && (
                  <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                    {prepareNotice}
                  </p>
                )}
              </div>
            </div>

            {isOnline && (missingWordsCount > 0 || missingTextsCount > 0) && (
              <button
                type="button"
                disabled={isPreparingAll}
                onClick={() => void handlePrepareTranslations()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer dark:bg-sky-500 dark:text-slate-950"
              >
                {isPreparingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span>
                  {isPreparingAll ? t.sync.preparingAll : t.sync.prepareAllBtn}
                </span>
              </button>
            )}
          </div>

          {/* Export Vocabulary (Unknown OR All Words) */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-3 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.sync.allWordsBoxTitle}
              </h3>
              <span className="font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
                {unknownCount} / {words.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.sync.allWordsBoxSub}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isPreparingAll}
                onClick={() => void handleDownloadBundle('all-words')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.sync.downloadJson} ({words.length})</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyBundle('all-words', 'all-words')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
              >
                {copiedType === 'all-words' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'all-words' ? t.sync.copied : t.sync.copyJson}</span>
              </button>
              <button
                type="button"
                disabled={isPreparingAll || unknownCount === 0}
                onClick={() => void handleDownloadBundle('unknown')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.sync.unknownBoxTitle} ({unknownCount})</span>
              </button>
            </div>
          </div>

          {/* Export ALL Reader Texts & Glossaries */}
          {texts.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-4 space-y-3 dark:border-slate-800">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.sync.readerBoxTitle}
                </h3>
                <span className="font-mono text-xs tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
                  {texts.length} · {totalSentencesCount}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.sync.readerBoxSub}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isPreparingAll}
                  onClick={() => void handleDownloadBundle('all-texts')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.sync.downloadAllTexts} ({texts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyBundle('all-texts', 'all-texts')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
                >
                  {copiedType === 'all-texts' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedType === 'all-texts' ? t.sync.copied : t.sync.copyAllTexts}</span>
                </button>
                {texts.length > 1 && (
                  <button
                    type="button"
                    disabled={isPreparingAll}
                    onClick={() => void handleDownloadBundle('latest-text')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.sync.downloadLatestText}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Export Grammar Challenge Tests & Results */}
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.sync.grammarBoxTitle}
              </h3>
              <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                {challengeTests.length} · {challengeAttempts.length}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.sync.grammarBoxSub}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyBundle('grammar', 'grammar')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
              >
                {copiedType === 'grammar' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'grammar' ? t.sync.copied : t.sync.copyGrammarJson}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadBundle('grammar')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.sync.downloadJson}</span>
              </button>
            </div>
          </div>

          {/* Export Full Backup (EVERYTHING) */}
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-4 dark:bg-emerald-500/10">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.sync.fullBundleTitle}
              </h3>
              <span className="font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-300">
                {words.length} · {texts.length} · {challengeTests.length} · {testHistory.length}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {t.sync.fullBundleSub}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isPreparingAll}
                onClick={() => void handleDownloadBundle('all')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950"
              >
                {isPreparingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{t.sync.downloadJson}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyBundle('all', 'all')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232]"
              >
                {copiedType === 'all' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'all' ? t.sync.copied : t.sync.copyAllJson}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Offline Installation Guide */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t.sync.guideTitle}
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              {t.sync.method1Title}
            </h3>
            <p>{t.sync.method1Intro}</p>
            <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm">
              <li>{t.sync.method1Step1}</li>
              <li>{t.sync.method1Step2}</li>
              <li>{t.sync.method1Step3}</li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              {t.sync.method2Title}
            </h3>
            <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm">
              <li>{t.sync.method2Step1}</li>
              <li>{t.sync.method2Step2}</li>
              <li>{t.sync.method2Step3}</li>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
