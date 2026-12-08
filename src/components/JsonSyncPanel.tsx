import React, { useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileJson,
  Image as ImageIcon,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import { CURATED_WORD_PACKS, packToVocabWords } from '../data/wordPacks';
import { getT } from '../i18n/translations';
import {
  AdaptiveState,
  AiProviderMode,
  AnalyzedText,
  AppLanguage,
  CefrExamAttempt,
  CefrExamPaper,
  BackupSnapshot,
  DailyTasksState,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarProgressData,
  GrammarQuestion,
  ListeningItem,
  MistakeRecord,
  OllamaConfig,
  ReadingSpeedRecord,
  StudyTimeData,
  SyncPreferences,
  TestResultRecord,
  ToeflAttemptRecord,
  TopicStatRecord,
  VocabWord,
  WritingSubmission,
} from '../types';
import { fetchOllamaTags } from '../utils/aiFetch';
import { textNeedsMultilang, wordNeedsMultilang } from '../utils/localizeSync';
import {
  buildSyncBundle,
  downloadJsonFile,
  parseAndMergeSyncJson,
} from '../utils/storage';
import {
  decryptBackupJson,
  encryptBackupJson,
  verifyBundleChecksum,
} from '../utils/backupCrypto';
import { getAvailableEnglishVoices } from '../utils/speech';

interface JsonSyncPanelProps {
  lang: AppLanguage;
  isOnline: boolean;
  canUseAi?: boolean;
  ollamaConfig: OllamaConfig;
  onChangeOllamaConfig: (cfg: OllamaConfig) => void;
  words: VocabWord[];
  texts: AnalyzedText[];
  listeningItems: ListeningItem[];
  writingSubmissions: WritingSubmission[];
  cefrExamPapers: CefrExamPaper[];
  cefrExamAttempts: CefrExamAttempt[];
  toeflAttempts?: ToeflAttemptRecord[];
  readingSpeedLogs?: ReadingSpeedRecord[];
  grammarQuestions: GrammarQuestion[];
  challengeTests: GrammarChallengeTest[];
  challengeAttempts: GrammarChallengeAttempt[];
  testHistory: TestResultRecord[];
  studyTime: StudyTimeData;
  grammarProgress: GrammarProgressData;
  topicStats: Record<string, TopicStatRecord>;
  dailyTasks: DailyTasksState;
  mistakes: MistakeRecord[];
  adaptiveState?: AdaptiveState;
  backupSnapshots?: BackupSnapshot[];
  preferences: SyncPreferences;
  onAddWordsBatch?: (words: VocabWord[]) => number;
  onSaveBackupSnapshot?: (snap: BackupSnapshot) => void;
  onPrepareAllMultilang: (includeImages?: boolean) => Promise<{
    words: VocabWord[];
    texts: AnalyzedText[];
    wordsUpdated: number;
    textsUpdated: number;
    imagesUpdated: number;
  }>;
  onImportComplete: (payload: {
    nextWords: VocabWord[];
    nextTexts: AnalyzedText[];
    nextGrammar: GrammarQuestion[];
    nextChallengeTests: GrammarChallengeTest[];
    nextChallengeAttempts: GrammarChallengeAttempt[];
    importedListeningItems?: ListeningItem[];
    importedWritingSubmissions?: WritingSubmission[];
    importedCefrExamPapers?: CefrExamPaper[];
    importedCefrExamAttempts?: CefrExamAttempt[];
    importedToeflAttempts?: ToeflAttemptRecord[];
    importedReadingSpeedLogs?: ReadingSpeedRecord[];
    importedHistory?: TestResultRecord[];
    importedStudyTime?: StudyTimeData;
    importedGrammarProgress?: GrammarProgressData;
    importedTopicStats?: Record<string, TopicStatRecord>;
    importedDailyTasks?: DailyTasksState;
    importedMistakes?: MistakeRecord[];
    importedAdaptiveState?: AdaptiveState;
    importedPreferences?: SyncPreferences;
    importMode?: 'merge' | 'mirror';
  }) => void;
}

export const JsonSyncPanel: React.FC<JsonSyncPanelProps> = ({
  lang,
  isOnline,
  canUseAi = false,
  ollamaConfig,
  onChangeOllamaConfig,
  words,
  texts,
  listeningItems,
  writingSubmissions,
  cefrExamPapers,
  cefrExamAttempts,
  toeflAttempts = [],
  readingSpeedLogs = [],
  grammarQuestions,
  challengeTests,
  challengeAttempts,
  testHistory,
  studyTime,
  grammarProgress,
  topicStats,
  dailyTasks,
  mistakes,
  adaptiveState,
  backupSnapshots = [],
  preferences,
  onAddWordsBatch,
  onSaveBackupSnapshot,
  onPrepareAllMultilang,
  onImportComplete,
}) => {
  const t = getT(lang);
  const [pasteInput, setPasteInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'mirror'>('merge');
  const [includeImagesInExport, setIncludeImagesInExport] = useState(true);
  const [backupPassword, setBackupPassword] = useState('');
  const [useEncryption, setUseEncryption] = useState(false);

  // Restore preview modal state
  const [pendingParsedBundle, setPendingParsedBundle] = useState<Record<string, unknown> | null>(null);
  const [checksumResult, setChecksumResult] = useState<{
    hasChecksum: boolean;
    valid: boolean;
    expected?: string;
    actual?: string;
  } | null>(null);

  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [isPreparingAll, setIsPreparingAll] = useState(false);
  const [prepareNotice, setPrepareNotice] = useState<string | null>(null);
  const [isTestingOllama, setIsTestingOllama] = useState(false);
  const [detectedModels, setDetectedModels] = useState<string[]>([]);
  const [modelDetails, setModelDetails] = useState<Array<{ name: string; sizeGb?: number; parameterSize?: string; quantization?: string }>>([]);
  const [runningModels, setRunningModels] = useState<Array<{ name: string; sizeVramGb?: number }>>([]);
  const [ollamaStatus, setOllamaStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const missingWordsCount = useMemo(
    () => words.filter((w) => wordNeedsMultilang(w)).length,
    [words]
  );
  const missingTextsCount = useMemo(
    () => texts.filter((tx) => textNeedsMultilang(tx)).length,
    [texts]
  );
  const missingImagesCount = useMemo(
    () => words.filter((w) => !w.imageUrl).length,
    [words]
  );

  const availableVoicesCount = useMemo(() => getAvailableEnglishVoices().length, []);

  const handleTestOllama = async () => {
    setIsTestingOllama(true);
    setOllamaStatus(null);
    try {
      const res = await fetchOllamaTags(ollamaConfig.baseUrl);
      if (res.ok) {
        setDetectedModels(res.models);
        setModelDetails(res.modelDetails || []);
        setRunningModels(res.runningModels || []);
        const preferredGemma = res.models.find((m) => m.toLowerCase().includes('gemma'));
        if (preferredGemma && !res.models.includes(ollamaConfig.model)) {
          onChangeOllamaConfig({
            ...ollamaConfig,
            model: preferredGemma,
            enabled: true,
          });
        }
        setOllamaStatus({
          type: 'success',
          text:
            res.models.length > 0
              ? `OK (${res.models.length}): ${res.models.join(', ')}`
              : 'Ollama reachable (no models pulled yet — run: ollama pull gemma3:4b)',
        });
      } else {
        setOllamaStatus({
          type: 'error',
          text: res.error || 'Ollama unreachable',
        });
      }
    } finally {
      setIsTestingOllama(false);
    }
  };

  const handlePrepareTranslations = async () => {
    if ((!isOnline && !canUseAi) || isPreparingAll) return;
    setIsPreparingAll(true);
    setPrepareNotice(null);
    try {
      const res = await onPrepareAllMultilang(includeImagesInExport);
      if (res.wordsUpdated > 0 || res.textsUpdated > 0 || res.imagesUpdated > 0) {
        setPrepareNotice(
          lang === 'ru'
            ? `Готово! Обновлено: слов ${res.wordsUpdated}, текстов ${res.textsUpdated}, картинок ${res.imagesUpdated}.`
            : lang === 'en'
            ? `Done! Prepared: ${res.wordsUpdated} words, ${res.textsUpdated} texts, ${res.imagesUpdated} photos.`
            : `Taýýar! Täzelendi: ${res.wordsUpdated} söz, ${res.textsUpdated} tekst, ${res.imagesUpdated} surat.`
        );
      } else {
        setPrepareNotice(t.sync.multilangReadyBadge);
      }
    } finally {
      setIsPreparingAll(false);
    }
  };

  const handleOneClickFullOfflineDownload = async () => {
    if (isPreparingAll) return;
    setIsPreparingAll(true);
    setPrepareNotice(null);
    try {
      const res = await onPrepareAllMultilang(includeImagesInExport);
      const bundle = buildSyncBundle({
        type: 'bundle',
        words: res.words,
        texts: res.texts,
        listeningItems,
        writingSubmissions,
        cefrExamPapers,
        cefrExamAttempts,
        toeflAttempts,
        readingSpeedLogs,
        grammarQuestions,
        challengeTests,
        challengeAttempts,
        testHistory,
        studyTime,
        grammarProgress,
        topicStats,
        dailyTasks,
        mistakes,
        adaptiveState,
        preferences,
      });

      let outputData: unknown = bundle;
      let fileExt = 'json';
      if (useEncryption && backupPassword.trim()) {
        const encrypted = await encryptBackupJson(JSON.stringify(bundle, null, 2), backupPassword.trim());
        outputData = encrypted;
        fileExt = 'enc.json';
      }

      const today = new Date().toISOString().slice(0, 10);
      downloadJsonFile(outputData, `dilci-offline-full-${today}.${fileExt}`);

      if (onSaveBackupSnapshot) {
        const payloadStr = JSON.stringify(outputData);
        onSaveBackupSnapshot({
          id: `snap-${Date.now()}`,
          createdAt: Date.now(),
          timestamp: Date.now(),
          label: `Full Backup (${new Date().toLocaleDateString()})`,
          wordCount: res.words.length,
          textCount: res.texts.length,
          checksum: '',
          encrypted: useEncryption && Boolean(backupPassword.trim()),
          sizeBytes: payloadStr.length,
          jsonPayload: payloadStr,
        });
      }

      setPrepareNotice(
        lang === 'ru'
          ? `Скачано! (слов: ${res.words.length}, картинок: ${res.imagesUpdated}, шифрование: ${useEncryption ? 'AES-GCM' : 'нет'})`
          : lang === 'en'
          ? `Downloaded! (${res.words.length} words, +${res.imagesUpdated} photos, encrypted: ${useEncryption})`
          : `Ýüklenip alyndy! (${res.words.length} söz, +${res.imagesUpdated} surat, şifrlenen: ${useEncryption})`
      );
    } catch (err) {
      setPrepareNotice(err instanceof Error ? err.message : 'Export error');
    } finally {
      setIsPreparingAll(false);
    }
  };

  const handleImportText = async (rawJson: string) => {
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

    let jsonStringToParse = trimmed;
    try {
      const parsedAny = JSON.parse(trimmed);
      if (parsedAny && typeof parsedAny === 'object' && parsedAny.dilciEncryptedBackup === 1) {
        if (!backupPassword.trim()) {
          setStatusMessage({
            type: 'error',
            text:
              lang === 'ru'
                ? 'Этот бэкап зашифрован. Введите пароль дешифрования выше.'
                : lang === 'en'
                ? 'This backup is encrypted. Please enter the decryption password above.'
                : 'Bu ätiýaçlyk şifrlenen. Ýokarda şifri açyş sözüni (password) ýazyň.',
          });
          return;
        }
        jsonStringToParse = await decryptBackupJson(parsedAny, backupPassword.trim());
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? `Decryption error: ${err.message}` : 'Failed to decrypt backup.',
      });
      return;
    }

    try {
      const parsedObj = JSON.parse(jsonStringToParse);
      const check = verifyBundleChecksum(parsedObj);
      setChecksumResult(check);
      setPendingParsedBundle(parsedObj);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? `JSON error: ${err.message}` : 'Failed to parse JSON.',
      });
    }
  };

  const confirmAndExecuteImport = () => {
    if (!pendingParsedBundle) return;
    try {
      const summary = parseAndMergeSyncJson(
        JSON.stringify(pendingParsedBundle),
        words,
        texts,
        grammarQuestions,
        challengeTests,
        challengeAttempts,
        importMode
      );
      onImportComplete({
        nextWords: summary.nextWords,
        nextTexts: summary.nextTexts,
        nextGrammar: summary.nextGrammar,
        nextChallengeTests: summary.nextChallengeTests,
        nextChallengeAttempts: summary.nextChallengeAttempts,
        importedListeningItems: summary.importedListeningItems,
        importedWritingSubmissions: summary.importedWritingSubmissions,
        importedCefrExamPapers: summary.importedCefrExamPapers,
        importedCefrExamAttempts: summary.importedCefrExamAttempts,
        importedToeflAttempts: summary.importedToeflAttempts,
        importedReadingSpeedLogs: summary.importedReadingSpeedLogs,
        importedHistory: summary.importedHistory,
        importedStudyTime: summary.importedStudyTime,
        importedGrammarProgress: summary.importedGrammarProgress,
        importedTopicStats: summary.importedTopicStats,
        importedDailyTasks: summary.importedDailyTasks,
        importedMistakes: summary.importedMistakes,
        importedAdaptiveState: summary.importedAdaptiveState,
        importedPreferences: summary.importedPreferences,
        importMode: summary.importMode,
      });

      setPendingParsedBundle(null);
      setPasteInput('');
      setStatusMessage({
        type: 'success',
        text:
          lang === 'ru'
            ? `Успешно импортировано! (слов: ${summary.nextWords.length}, тестов: ${summary.nextChallengeAttempts.length})`
            : lang === 'en'
            ? `Successfully imported! (${summary.nextWords.length} words, ${summary.nextChallengeAttempts.length} tests)`
            : `Üstünlikli kabul edildi! (${summary.nextWords.length} söz, ${summary.nextChallengeAttempts.length} barlag)`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Import merge error',
      });
    }
  };

  const handleFile = async (file: File) => {
    try {
      const text = await file.text();
      void handleImportText(text);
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

      {/* ==================== Dilçi 2.0: Curated Word Packs Loader ==================== */}
      <div className="rounded-xl border border-sky-500/35 bg-white p-5 sm:p-6 space-y-4 dark:bg-[#131924]">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ru' ? 'Готовые наборы слов (Curated Word Packs)' : lang === 'en' ? 'Curated Offline Word Packs' : 'Taýýar Söz Toparlary (Curated Packs)'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ru'
              ? 'Загрузите академическую лексику, бизнес-слова, идиомы или фразовые глаголы в 1 клик.'
              : lang === 'en'
              ? 'Load Academic, Business, Daily, Phrasal Verbs, or Idiom packs instantly for offline study.'
              : 'Akademiki, biznes, gündelik sözleri ýa-da idiomalary 1 basyşda sözlüge goşuň.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {CURATED_WORD_PACKS.map((pack) => {
            const title =
              lang === 'ru' ? pack.titleRu : lang === 'en' ? pack.titleEn : pack.titleTk;
            const desc =
              lang === 'ru' ? pack.descriptionRu : lang === 'en' ? pack.descriptionEn : pack.descriptionTk;
            return (
              <div
                key={pack.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 flex flex-col justify-between dark:border-slate-800 dark:bg-[#0B0F17]/70"
              >
                <div className="space-y-1">
                  <span className="font-mono text-[10px] uppercase font-bold text-sky-600 dark:text-sky-400">
                    {pack.category} · {pack.words.length} {lang === 'ru' ? 'слов' : lang === 'en' ? 'words' : 'söz'}
                  </span>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{desc}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {onAddWordsBatch && (
                    <button
                      type="button"
                      onClick={() => {
                        const batch = packToVocabWords(pack);
                        const added = onAddWordsBatch(batch);
                        setPrepareNotice(
                          lang === 'ru'
                            ? `Добавлено слов: ${added} из набора "${title}"`
                            : lang === 'en'
                            ? `Added ${added} words from "${title}"`
                            : `"${title}" toplumundan ${added} söz goşuldy`
                        );
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{lang === 'ru' ? 'Загрузить' : lang === 'en' ? 'Load Pack' : 'Ýükle'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const batch = packToVocabWords(pack);
                      const bundle = buildSyncBundle({ type: 'words', words: batch, packName: pack.id });
                      downloadJsonFile(bundle, `dilci-pack-${pack.id}.json`);
                    }}
                    aria-label="Export pack json"
                    className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1-Click Full Offline Bundle Hero Card with Encryption Option */}
      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-5 sm:p-6 space-y-4 dark:bg-emerald-500/10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50">
              {t.sync.oneClickHeroTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.sync.oneClickHeroSub}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              <span>{words.length} words</span>
              <span>{texts.length} texts</span>
              <span>{listeningItems.length} listening</span>
              <span>{cefrExamPapers.length} exams</span>
              <span>{toeflAttempts.length} TOEFL</span>
              <span>{mistakes.length} mistakes</span>
              <span className={missingImagesCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                {t.sync.missingImagesCountLabel} {missingImagesCount}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isPreparingAll}
            onClick={() => void handleOneClickFullOfflineDownload()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer shrink-0 dark:bg-emerald-500 dark:text-slate-950"
          >
            {isPreparingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>
              {isPreparingAll ? t.sync.oneClickPreparing : t.sync.oneClickDownloadBtn}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-emerald-500/20">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeImagesInExport}
              onChange={(e) => setIncludeImagesInExport(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <ImageIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{t.sync.includeImagesToggle}</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useEncryption}
              onChange={(e) => setUseEncryption(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>
              {lang === 'ru' ? 'Зашифровать бэкап (AES-GCM)' : lang === 'en' ? 'Encrypt Backup (AES-GCM)' : 'Şifreli Ätiýaçlyk (AES-GCM)'}
            </span>
          </label>

          {useEncryption && (
            <input
              type="password"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder={lang === 'ru' ? 'Пароль шифрования...' : lang === 'en' ? 'Encryption password...' : 'Şifrleýiş açary (password)...'}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
          )}
        </div>

        {prepareNotice && (
          <p className="rounded-lg border border-emerald-500/30 bg-white/80 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:bg-[#0B0F17]/70 dark:text-emerald-300">
            {prepareNotice}
          </p>
        )}
      </div>

      {/* Offline AI Model (Ollama / Gemma) Setup Card with modelDetails & runningModels */}
      <div className="rounded-xl border border-violet-500/35 bg-white p-5 sm:p-6 space-y-4 dark:bg-[#131924]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Bot className="h-5 w-5 text-violet-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t.sync.ollamaCardTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {t.sync.ollamaCardSub}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-800 dark:text-violet-200 cursor-pointer">
            <input
              type="checkbox"
              checked={ollamaConfig.enabled}
              onChange={(e) =>
                onChangeOllamaConfig({ ...ollamaConfig, enabled: e.target.checked })
              }
              className="h-4 w-4 rounded border-violet-400 text-violet-600 focus:ring-violet-500"
            />
            <span>{t.sync.ollamaEnableLabel}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {t.sync.ollamaUrlLabel}
            </label>
            <input
              type="text"
              value={ollamaConfig.baseUrl}
              onChange={(e) =>
                onChangeOllamaConfig({ ...ollamaConfig, baseUrl: e.target.value })
              }
              placeholder="http://127.0.0.1:11434"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {t.sync.ollamaModelLabel}
            </label>
            <input
              type="text"
              value={ollamaConfig.model}
              onChange={(e) =>
                onChangeOllamaConfig({ ...ollamaConfig, model: e.target.value })
              }
              placeholder="gemma3:4b"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {t.sync.ollamaProviderLabel}
            </label>
            <select
              value={ollamaConfig.providerMode}
              onChange={(e) =>
                onChangeOllamaConfig({
                  ...ollamaConfig,
                  providerMode: e.target.value as AiProviderMode,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            >
              <option value="auto">{t.sync.ollamaModeAuto}</option>
              <option value="ollama">{t.sync.ollamaModeOllama}</option>
              <option value="gemini">{t.sync.ollamaModeGemini}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isTestingOllama}
            onClick={() => void handleTestOllama()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-500/20 disabled:opacity-60 cursor-pointer dark:text-violet-300"
          >
            {isTestingOllama ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{isTestingOllama ? t.sync.ollamaTesting : t.sync.ollamaTestBtn}</span>
          </button>

          {modelDetails.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {modelDetails.map((m) => (
                <div
                  key={m.name}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-mono dark:border-slate-700 dark:bg-[#0B0F17]"
                >
                  <span className="font-semibold text-violet-600 dark:text-violet-400">{m.name}</span>{' '}
                  <span className="text-slate-500">
                    ({m.sizeGb ? `${m.sizeGb}GB` : ''} {m.parameterSize || ''} {m.quantization || ''})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {runningModels.length > 0 && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono">
            🟢 Active VRAM Models: {runningModels.map((r) => `${r.name} (${r.sizeVramGb ?? 0}GB VRAM)`).join(', ')}
          </p>
        )}

        {ollamaStatus && (
          <p
            className={`rounded-lg border px-3 py-2 text-xs ${
              ollamaStatus.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
            }`}
          >
            {ollamaStatus.text}
          </p>
        )}
      </div>

      {/* ==================== Dilçi 2.0: Audio Offline Library Status ==================== */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-3 dark:border-slate-800 dark:bg-[#131924]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'ru' ? 'Статус автономной аудиобиблиотеки' : lang === 'en' ? 'Offline Audio Library Status' : 'Offline Audio Kit Ýagdaýy'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B0F17]">
            <span className="text-slate-500">{lang === 'ru' ? 'Доступные TTS голоса' : lang === 'en' ? 'TTS Voices Detected' : 'Tapylan TTS Sesler'}</span>
            <p className="mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400">{availableVoicesCount}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B0F17]">
            <span className="text-slate-500">{lang === 'ru' ? 'Кэшированные треки' : lang === 'en' ? 'Listening Tracks' : 'Diňlenýän Trekler'}</span>
            <p className="mt-1 text-base font-bold text-sky-600 dark:text-sky-400">{listeningItems.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B0F17]">
            <span className="text-slate-500">{lang === 'ru' ? 'Резервные снимки' : lang === 'en' ? 'Backup Snapshots' : 'Ätiýaçlyk Öýjükleri'}</span>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-slate-50">{backupSnapshots.length}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Import / Paste / Drop JSON (Offline Computer Receiver) */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.sync.importTitle}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {t.sync.pasteOrJson}
            </span>
          </div>

          {/* Import Mode Toggle: Smart Merge vs Exact 1:1 Mirror */}
          <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 dark:border-slate-800 dark:bg-[#0B0F17]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.sync.importModeLabel}
              </span>
              <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-[#131924]">
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    importMode === 'merge'
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.sync.importModeMerge}
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('mirror')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    importMode === 'mirror'
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.sync.importModeMirror}
                </button>
              </div>
            </div>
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
              accept=".json,.enc.json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
                e.target.value = '';
              }}
            />
          </div>

          <div className="mt-5 space-y-3">
            <label
              htmlFor="json-paste-area"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              {t.sync.pasteLabel}
            </label>
            <textarea
              id="json-paste-area"
              rows={6}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder={t.sync.pastePlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => void handleImportText(pasteInput)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-500 dark:text-slate-950"
            >
              <FileJson className="h-4 w-4" />
              <span>{lang === 'ru' ? 'Предпросмотр импорта' : lang === 'en' ? 'Preview Import Bundle' : 'Ýükleme Öňdän Görnüşi'}</span>
            </button>
          </div>

          {statusMessage && (
            <div
              role="status"
              className={`mt-4 rounded-lg border px-4 py-3 text-xs ${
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
              </div>
            </div>

            {(isOnline || canUseAi) && (missingWordsCount > 0 || missingTextsCount > 0) && (
              <button
                type="button"
                disabled={isPreparingAll}
                onClick={() => void handlePrepareTranslations()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer dark:bg-sky-500 dark:text-slate-950"
              >
                {isPreparingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span>{t.sync.prepareAllBtn}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Restore Preview Modal */}
      {pendingParsedBundle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl dark:border-slate-800 dark:bg-[#131924]">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              {lang === 'ru' ? 'Предпросмотр импорта и проверка целостности' : lang === 'en' ? 'Import Preview & Checksum Verification' : 'Ýükleme Öňdän Görnüşi we Barlag'}
            </h3>

            {checksumResult && (
              <div
                className={`rounded-lg border p-3 text-xs flex items-center gap-2.5 ${
                  !checksumResult.hasChecksum
                    ? 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#0B0F17]'
                    : checksumResult.valid
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-semibold'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200 font-semibold'
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {!checksumResult.hasChecksum
                    ? (lang === 'ru' ? 'Контрольная сумма отсутствует в бэкапе.' : lang === 'en' ? 'No checksum found in bundle.' : 'Çeksum ýok.')
                    : checksumResult.valid
                    ? (lang === 'ru' ? '✓ Контрольная сумма FNV-1a проверена и подтверждена.' : lang === 'en' ? '✓ Checksum FNV-1a verified valid.' : '✓ Çeksum FNV-1a dogry.')
                    : (lang === 'ru' ? '⚠ Предупреждение: Контрольная сумма не совпадает!' : lang === 'en' ? '⚠ Warning: Checksum verification mismatch!' : '⚠ Duýduryş: Çeksum gabat gelenok!')}
                </span>
              </div>
            )}

            <div className="rounded-lg bg-slate-50 p-3 text-xs space-y-1 font-mono text-slate-700 dark:bg-[#0B0F17] dark:text-slate-300">
              <p>Words: {Array.isArray((pendingParsedBundle as any).words) ? (pendingParsedBundle as any).words.length : 0}</p>
              <p>Texts: {Array.isArray((pendingParsedBundle as any).texts) ? (pendingParsedBundle as any).texts.length : 0}</p>
              <p>Exams / TOEFL: {Array.isArray((pendingParsedBundle as any).toeflAttempts) ? (pendingParsedBundle as any).toeflAttempts.length : 0}</p>
              <p>Mistakes: {Array.isArray((pendingParsedBundle as any).mistakes) ? (pendingParsedBundle as any).mistakes.length : 0}</p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingParsedBundle(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'ru' ? 'Отмена' : lang === 'en' ? 'Cancel' : 'Bes et'}
              </button>
              <button
                type="button"
                onClick={confirmAndExecuteImport}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                {lang === 'ru' ? 'Подтвердить и импортировать' : lang === 'en' ? 'Confirm Import' : 'Kabul Et'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
