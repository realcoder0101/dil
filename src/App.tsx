import { useEffect, useRef, useState } from 'react';
import { Bot, Clock, Download, FileJson, Loader2, Wifi, WifiOff } from 'lucide-react';
import { DailyTasksStudio } from './components/DailyTasksStudio';
import { ExamsStudio } from './components/ExamsStudio';
import { GamesStudio } from './components/GamesStudio';
import { GrammarStudio } from './components/GrammarStudio';
import { Header } from './components/Header';
import { HomeDashboard } from './components/HomeDashboard';
import { JsonSyncPanel } from './components/JsonSyncPanel';
import { ListeningStudio } from './components/ListeningStudio';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SpeakingStudio } from './components/SpeakingStudio';
import { StatsView } from './components/StatsView';
import { TextReaderStudio } from './components/TextReaderStudio';
import { VocabularyStudio } from './components/VocabularyStudio';
import { WritingStudio } from './components/WritingStudio';
import { DailyTaskStage } from './data/dailyTasksCurriculum';
import { LevelExamSpec } from './data/grammarCurriculum';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { resolveGamePromptLang, resolveWordGlossLang } from './i18n/offlineGlosses';
import { formatDuration, getT } from './i18n/translations';
import {
  AdaptiveState,
  AnalyzedText,
  AppLanguage,
  BackupSnapshot,
  CefrExamAttempt,
  CefrExamPaper,
  DailyTasksState,
  DailyTaskStageProgress,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarProgressData,
  GrammarQuestion,
  ListeningItem,
  MistakeCategory,
  MistakeRecord,
  OllamaConfig,
  ReadingSpeedRecord,
  StudyTimeData,
  SyncPreferences,
  TabId,
  TestResultRecord,
  ToeflAttemptRecord,
  TopicStatRecord,
  VocabWord,
  WordStatus,
  WritingSubmission,
} from './types';
import { classifyMistakeCategory } from './utils/adaptiveEngine';
import { canUseAiClient, refreshAiCapability } from './utils/aiFetch';
import {
  fetchImagesForMissingWordsOnline,
  localizeTextsListOnline,
  localizeWordsListOnline,
} from './utils/localizeSync';
import {
  buildSyncBundle,
  downloadJsonFile,
  loadAdaptiveState,
  loadBackupSnapshots,
  loadCefrExamAttempts,
  loadCefrExamPapers,
  loadChallengeAttempts,
  loadChallengeTests,
  loadDailyTasksState,
  loadEnGamePromptLang,
  loadEnGlossMode,
  loadGrammarProgress,
  loadGrammarQuestions,
  loadHistory,
  loadLanguage,
  loadListeningItems,
  loadMistakes,
  loadOllamaConfig,
  loadReadingSpeedLogs,
  loadStudyTime,
  loadTexts,
  loadTheme,
  loadToeflAttempts,
  loadTopicStats,
  loadWords,
  loadWritingSubmissions,
  mergeDailyTasksState,
  mergeGrammarProgressData,
  mergeMistakes,
  mergeStudyTimeData,
  mergeTestHistory,
  mergeTopicStats,
  saveAdaptiveState,
  saveBackupSnapshots,
  saveCefrExamAttempts,
  saveCefrExamPapers,
  saveChallengeAttempts,
  saveChallengeTests,
  saveDailyTasksState,
  saveEnGamePromptLang,
  saveEnGlossMode,
  saveGrammarProgress,
  saveGrammarQuestions,
  saveHistory,
  saveLanguage,
  saveListeningItems,
  saveMistakes,
  saveOllamaConfig,
  saveReadingSpeedLogs,
  saveStudyTime,
  saveTexts,
  saveTheme,
  saveToeflAttempts,
  saveTopicStats,
  saveWords,
  saveWritingSubmissions,
  toLocalDateKey,
} from './utils/storage';
import { loadWordImagesFromIdb } from './utils/wordImageStore';

const LANGUAGES: { code: AppLanguage; label: string }[] = [
  { code: 'tk', label: 'TK' },
  { code: 'ru', label: 'RU' },
  { code: 'en', label: 'EN' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [language, setLanguage] = useState<AppLanguage>(() => loadLanguage());
  const [enGlossMode, setEnGlossMode] = useState<AppLanguage>(() => loadEnGlossMode());
  const [enGamePromptLang, setEnGamePromptLang] = useState<'tk' | 'ru'>(() =>
    loadEnGamePromptLang()
  );
  const [ollamaConfig, setOllamaConfig] = useState<OllamaConfig>(() =>
    loadOllamaConfig()
  );
  const [isLocalizingWords, setIsLocalizingWords] = useState(false);
  const [isFetchingImages, setIsFetchingImages] = useState(false);
  const [isQuickExporting, setIsQuickExporting] = useState(false);
  const [words, setWords] = useState<VocabWord[]>(() => loadWords());
  const [texts, setTexts] = useState<AnalyzedText[]>(() => loadTexts());
  const [grammarQuestions, setGrammarQuestions] = useState<GrammarQuestion[]>(
    () => loadGrammarQuestions()
  );
  const [challengeTests, setChallengeTests] = useState<GrammarChallengeTest[]>(
    () => loadChallengeTests()
  );
  const [challengeAttempts, setChallengeAttempts] = useState<GrammarChallengeAttempt[]>(
    () => loadChallengeAttempts()
  );
  const [history, setHistory] = useState<TestResultRecord[]>(() =>
    loadHistory()
  );
  const [studyTime, setStudyTime] = useState<StudyTimeData>(() =>
    loadStudyTime()
  );
  const [grammarProgress, setGrammarProgress] = useState<GrammarProgressData>(
    () => loadGrammarProgress()
  );
  const [topicStats, setTopicStats] = useState<Record<string, TopicStatRecord>>(
    () => loadTopicStats()
  );
  const [dailyTasks, setDailyTasks] = useState<DailyTasksState>(() =>
    loadDailyTasksState()
  );
  const [listeningItems, setListeningItems] = useState<ListeningItem[]>(() =>
    loadListeningItems()
  );
  const [writingSubmissions, setWritingSubmissions] = useState<WritingSubmission[]>(() =>
    loadWritingSubmissions()
  );
  const [cefrExamPapers, setCefrExamPapers] = useState<CefrExamPaper[]>(() =>
    loadCefrExamPapers()
  );
  const [cefrExamAttempts, setCefrExamAttempts] = useState<CefrExamAttempt[]>(() =>
    loadCefrExamAttempts()
  );
  const [toeflAttempts, setToeflAttempts] = useState<ToeflAttemptRecord[]>(() =>
    loadToeflAttempts()
  );
  const [readingSpeedLogs, setReadingSpeedLogs] = useState<ReadingSpeedRecord[]>(() =>
    loadReadingSpeedLogs()
  );
  const [adaptiveState, setAdaptiveState] = useState<AdaptiveState>(() =>
    loadAdaptiveState()
  );
  const [backupSnapshots, setBackupSnapshots] = useState<BackupSnapshot[]>(() =>
    loadBackupSnapshots()
  );
  const [mistakes, setMistakes] = useState<MistakeRecord[]>(() => loadMistakes());

  const studyTimeRef = useRef(studyTime);
  studyTimeRef.current = studyTime;
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const attemptedLocalizeIdsRef = useRef<Set<string>>(new Set());

  const isOnline = useOnlineStatus();
  const canUseAi = canUseAiClient(isOnline, ollamaConfig);
  const t = getT(language);
  const meaningLang = resolveWordGlossLang(language, enGlossMode);
  const gamePromptLang = resolveGamePromptLang(language, enGamePromptLang);

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveLanguage(language);
  }, [language]);

  useEffect(() => {
    saveEnGlossMode(enGlossMode);
  }, [enGlossMode]);

  useEffect(() => {
    saveEnGamePromptLang(enGamePromptLang);
  }, [enGamePromptLang]);

  useEffect(() => {
    saveOllamaConfig(ollamaConfig);
  }, [ollamaConfig]);

  // Hydrate cached word illustrations from IndexedDB when localStorage stayed lean
  useEffect(() => {
    let active = true;
    void loadWordImagesFromIdb().then((imgMap) => {
      if (!active) return;
      if (Object.keys(imgMap).length === 0) return;
      setWords((prev) => {
        let updated = false;
        const next = prev.map((w) => {
          if (!w.imageUrl && imgMap[w.id]) {
            updated = true;
            return { ...w, imageUrl: imgMap[w.id] };
          }
          return w;
        });
        return updated ? next : prev;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Automatically probe backend /api/health and local Ollama (e.g. Gemma)
  useEffect(() => {
    let active = true;
    void refreshAiCapability(ollamaConfig.baseUrl).then((cap) => {
      if (!active) return;
      if (
        !ollamaConfig.enabled &&
        ollamaConfig.providerMode !== 'gemini' &&
        cap.ollamaModel &&
        (!cap.hasGeminiKey || !isOnline)
      ) {
        setOllamaConfig((prev) =>
          prev.enabled
            ? prev
            : {
                ...prev,
                enabled: true,
                baseUrl: cap.ollamaUrl || prev.baseUrl,
                model: prev.model.trim() || cap.ollamaModel,
              }
        );
      }
    });
    return () => {
      active = false;
    };
  }, [isOnline, ollamaConfig.baseUrl, ollamaConfig.enabled, ollamaConfig.providerMode]);

  const localizeMissingWords = async (forceRetry = false) => {
    if (!canUseAi || isLocalizingWords) return;
    setIsLocalizingWords(true);
    try {
      const { words: updated, updatedCount } = await localizeWordsListOnline(
        wordsRef.current,
        {
          maxWords: 40,
          skipIds: forceRetry ? undefined : attemptedLocalizeIdsRef.current,
        }
      );
      if (updatedCount > 0) {
        setWords(updated);
        saveWords(updated);
      }
    } catch {
      // silent fallback to offline glosses
    } finally {
      setIsLocalizingWords(false);
    }
  };

  const handleFetchMissingImages = async () => {
    if (!isOnline || isFetchingImages) return;
    setIsFetchingImages(true);
    try {
      const res = await fetchImagesForMissingWordsOnline(wordsRef.current, meaningLang);
      if (res.updatedCount > 0) {
        setWords(res.words);
        saveWords(res.words);
      }
    } catch {
      // ignore partial failures
    } finally {
      setIsFetchingImages(false);
    }
  };

  const prepareAllMultilangForSync = async (
    includeImages = true
  ): Promise<{
    words: VocabWord[];
    texts: AnalyzedText[];
    wordsUpdated: number;
    textsUpdated: number;
    imagesUpdated: number;
  }> => {
    let workingWords = wordsRef.current;
    let workingTexts = textsRef.current;
    let wordsUpdated = 0;
    let textsUpdated = 0;
    let imagesUpdated = 0;

    if (!canUseAi && !isOnline) {
      return {
        words: workingWords,
        texts: workingTexts,
        wordsUpdated: 0,
        textsUpdated: 0,
        imagesUpdated: 0,
      };
    }

    setIsLocalizingWords(true);
    if (includeImages && isOnline) setIsFetchingImages(true);
    try {
      if (canUseAi) {
        const wRes = await localizeWordsListOnline(workingWords);
        workingWords = wRes.words;
        wordsUpdated = wRes.updatedCount;
        if (wRes.updatedCount > 0) {
          setWords(wRes.words);
          saveWords(wRes.words);
        }

        const tRes = await localizeTextsListOnline(workingTexts);
        workingTexts = tRes.texts;
        textsUpdated = tRes.updatedCount;
        if (tRes.updatedCount > 0) {
          setTexts(tRes.texts);
          saveTexts(tRes.texts);
        }
      }

      if (includeImages && isOnline) {
        const imgRes = await fetchImagesForMissingWordsOnline(workingWords, meaningLang);
        workingWords = imgRes.words;
        imagesUpdated = imgRes.updatedCount;
        if (imgRes.updatedCount > 0) {
          setWords(imgRes.words);
          saveWords(imgRes.words);
        }
      }

      return {
        words: workingWords,
        texts: workingTexts,
        wordsUpdated,
        textsUpdated,
        imagesUpdated,
      };
    } finally {
      setIsLocalizingWords(false);
      setIsFetchingImages(false);
    }
  };

  const handleQuickOneClickOfflineDownload = async () => {
    if (isQuickExporting) return;
    setIsQuickExporting(true);
    try {
      const prepared = await prepareAllMultilangForSync(true);
      const bundle = buildSyncBundle({
        type: 'bundle',
        words: prepared.words,
        texts: prepared.texts,
        listeningItems,
        writingSubmissions,
        cefrExamPapers,
        cefrExamAttempts,
        toeflAttempts,
        readingSpeedLogs,
        grammarQuestions,
        challengeTests,
        challengeAttempts,
        testHistory: history,
        studyTime,
        grammarProgress,
        topicStats,
        dailyTasks,
        mistakes,
        adaptiveState,
        preferences: {
          language,
          enGlossMode,
          enGamePromptLang,
          theme,
          ollamaConfig,
        },
      });
      const todayStr = new Date().toISOString().slice(0, 10);
      downloadJsonFile(bundle, `dilci-offline-full-${todayStr}.json`);
    } finally {
      setIsQuickExporting(false);
    }
  };

  useEffect(() => {
    if (!isOnline) return;
    if (language === 'ru' || language === 'en') {
      void localizeMissingWords(false);
    }
  }, [isOnline, language, words.length]);

  // Active study timer: counts seconds while tab is visible, persists every 5s and on hide/unload
  useEffect(() => {
    let ticksSinceSave = 0;
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const todayKey = toLocalDateKey(new Date());
      setStudyTime((prev) => {
        const next: StudyTimeData = {
          totalSeconds: prev.totalSeconds + 1,
          dailySeconds: {
            ...prev.dailySeconds,
            [todayKey]: (prev.dailySeconds[todayKey] ?? 0) + 1,
          },
        };
        ticksSinceSave++;
        if (ticksSinceSave >= 5) {
          ticksSinceSave = 0;
          saveStudyTime(next);
        }
        return next;
      });
    }, 1000);

    const flush = () => saveStudyTime(studyTimeRef.current);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      clearInterval(interval);
      flush();
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectTab = (tab: TabId) => {
    setActiveTab(tab);
    setAdaptiveState((prev) => {
      const todayKeyNow = toLocalDateKey(new Date());
      let streakDays = prev.streakDays || 1;
      if (prev.lastStudyDateKey && prev.lastStudyDateKey !== todayKeyNow) {
        const lastMs = new Date(`${prev.lastStudyDateKey}T00:00:00`).getTime();
        const nowMs = new Date(`${todayKeyNow}T00:00:00`).getTime();
        const diffDays = Math.round((nowMs - lastMs) / 86400000);
        streakDays = diffDays === 1 ? streakDays + 1 : 1;
      }
      const next: AdaptiveState = {
        ...prev,
        lastActiveTab: tab === 'home' ? prev.lastActiveTab : tab,
        streakDays,
        lastStudyDateKey: todayKeyNow,
      };
      saveAdaptiveState(next);
      return next;
    });
  };

  const handleUpdateTargetBand = (band: number) => {
    setAdaptiveState((prev) => {
      const next: AdaptiveState = { ...prev, targetToeflBand: band };
      saveAdaptiveState(next);
      return next;
    });
  };

  const handleAddWord = (newWord: VocabWord) => {
    setWords((prev) => {
      const existingIdx = prev.findIndex(
        (w) => w.word.toLowerCase() === newWord.word.toLowerCase()
      );
      let next: VocabWord[];
      if (existingIdx >= 0) {
        next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          ...newWord,
          id: next[existingIdx].id,
          status: 'unknown',
          updatedAt: Date.now(),
        };
      } else {
        next = [newWord, ...prev];
      }
      saveWords(next);
      return next;
    });
  };

  const handleAddWordsBatch = (newWords: VocabWord[]): number => {
    const syncExisting = new Set(words.map((w) => w.word.toLowerCase().trim()));
    const expectedAddedCount = newWords.reduce((acc, w) => {
      const key = w.word.toLowerCase().trim();
      if (key && !syncExisting.has(key)) {
        syncExisting.add(key);
        return acc + 1;
      }
      return acc;
    }, 0);

    setWords((prev) => {
      const existingSet = new Set(prev.map((w) => w.word.toLowerCase().trim()));
      const uniqueToAdd: VocabWord[] = [];
      for (const w of newWords) {
        const key = w.word.toLowerCase().trim();
        if (key && !existingSet.has(key)) {
          existingSet.add(key);
          uniqueToAdd.push(w);
        }
      }
      if (uniqueToAdd.length === 0) return prev;
      const next = [...uniqueToAdd, ...prev];
      saveWords(next);
      return next;
    });

    return expectedAddedCount;
  };

  const handleToggleWordStatus = (id: string, nextStatus: WordStatus) => {
    setWords((prev) => {
      const next = prev.map((w) =>
        w.id === id ? { ...w, status: nextStatus, updatedAt: Date.now() } : w
      );
      saveWords(next);
      return next;
    });
  };

  const handleUpdateWord = (updatedWord: VocabWord) => {
    setWords((prev) => {
      const next = prev.map((w) =>
        w.id === updatedWord.id
          ? { ...updatedWord, updatedAt: Date.now() }
          : w
      );
      saveWords(next);
      return next;
    });
  };

  const handleDeleteWord = (id: string) => {
    setWords((prev) => {
      const next = prev.filter((w) => w.id !== id);
      saveWords(next);
      return next;
    });
  };

  const handleAddText = (newText: AnalyzedText) => {
    setTexts((prev) => {
      const next = [newText, ...prev];
      saveTexts(next);
      return next;
    });
  };

  const handleUpdateText = (updatedText: AnalyzedText) => {
    setTexts((prev) => {
      const next = prev.map((tItem) => (tItem.id === updatedText.id ? updatedText : tItem));
      saveTexts(next);
      return next;
    });
  };

  const handleDeleteText = (id: string) => {
    setTexts((prev) => {
      const next = prev.filter((tItem) => tItem.id !== id);
      saveTexts(next);
      return next;
    });
  };

  const handleAddListeningItem = (item: ListeningItem) => {
    setListeningItems((prev) => {
      if (prev.some((x) => x.id === item.id)) return prev;
      const next = [item, ...prev];
      saveListeningItems(next);
      return next;
    });
  };

  const handleAddWritingSubmission = (item: WritingSubmission) => {
    setWritingSubmissions((prev) => {
      const next = [item, ...prev].slice(0, 60);
      saveWritingSubmissions(next);
      return next;
    });
  };

  const handleAddCefrExamPaper = (paper: CefrExamPaper) => {
    setCefrExamPapers((prev) => {
      if (prev.some((p) => p.id === paper.id)) return prev;
      const next = [paper, ...prev];
      saveCefrExamPapers(next);
      return next;
    });
  };

  const handleRecordCefrExamAttempt = (attempt: CefrExamAttempt) => {
    setCefrExamAttempts((prev) => {
      const next = [attempt, ...prev].slice(0, 80);
      saveCefrExamAttempts(next);
      return next;
    });
  };

  const handleRecordToeflAttempt = (attempt: ToeflAttemptRecord) => {
    setToeflAttempts((prev) => {
      const next = [attempt, ...prev].slice(0, 60);
      saveToeflAttempts(next);
      return next;
    });
  };

  const handleRecordReadingSpeed = (record: ReadingSpeedRecord) => {
    setReadingSpeedLogs((prev) => {
      const next = [record, ...prev].slice(0, 80);
      saveReadingSpeedLogs(next);
      return next;
    });
  };

  const handleResolveMistakeCategory = (category: MistakeCategory) => {
    setMistakes((prev) => {
      const next = prev.map((m) =>
        classifyMistakeCategory(m) === category ? { ...m, resolved: true } : m
      );
      saveMistakes(next);
      return next;
    });
  };

  const handleSaveBackupSnapshot = (snap: BackupSnapshot) => {
    setBackupSnapshots((prev) => {
      const next = [snap, ...prev].slice(0, 8);
      saveBackupSnapshots(next);
      return next;
    });
  };

  const handleAddGrammarQuestions = (qs: GrammarQuestion[]) => {
    setGrammarQuestions((prev) => {
      const next = [...qs, ...prev];
      saveGrammarQuestions(next);
      return next;
    });
  };

  const handleAddChallengeTest = (test: GrammarChallengeTest) => {
    setChallengeTests((prev) => {
      if (prev.some((item) => item.id === test.id)) return prev;
      const next = [...prev, test];
      saveChallengeTests(next);
      return next;
    });
  };

  const handleRecordChallengeAttempt = (attempt: GrammarChallengeAttempt) => {
    setChallengeAttempts((prev) => {
      const next = [attempt, ...prev].slice(0, 120);
      saveChallengeAttempts(next);
      return next;
    });
  };

  const handleToggleUnitComplete = (unitId: string) => {
    setGrammarProgress((prev) => {
      const exists = prev.completedUnits.includes(unitId);
      const nextUnits = exists
        ? prev.completedUnits.filter((u) => u !== unitId)
        : [...prev.completedUnits, unitId];
      const next = { ...prev, completedUnits: nextUnits };
      saveGrammarProgress(next);
      return next;
    });
  };

  const handleRecordLevelExam = (
    examId: LevelExamSpec['id'],
    score: number,
    total: number,
    weakUnits: string[]
  ) => {
    const pct = (score / Math.max(1, total)) * 100;
    const passed = pct >= (examId === 'PLACEMENT' ? 75 : 80);

    setGrammarProgress((prev) => {
      let nextLevel = prev.estimatedLevel;
      if (examId === 'A1_TO_A2' && passed) {
        if (nextLevel === 'A1') nextLevel = 'A2';
      } else if (examId === 'A2_TO_B1' && passed) {
        if (nextLevel === 'A1' || nextLevel === 'A2') nextLevel = 'B1';
      } else if (examId === 'B1_TO_B2' && passed) {
        nextLevel = 'B2';
      } else if (examId === 'PLACEMENT') {
        if (pct >= 85) nextLevel = 'B2';
        else if (pct >= 65) nextLevel = 'B1';
        else if (pct >= 45) nextLevel = 'A2';
        else nextLevel = 'A1';
      }

      const next: GrammarProgressData = {
        ...prev,
        estimatedLevel: nextLevel,
        levelResults: {
          ...prev.levelResults,
          [examId]: {
            score,
            total,
            passed,
            timestamp: Date.now(),
            weakUnits,
          },
        },
      };
      saveGrammarProgress(next);
      return next;
    });
  };

  const handleRecordTopicStat = (
    topicKey: string,
    topicName: string,
    category: TopicStatRecord['category'],
    correct: number,
    total: number
  ) => {
    if (!topicKey || total <= 0) return;
    const pct = Math.round((correct / total) * 100);
    setTopicStats((prev) => {
      const existing = prev[topicKey];
      const nextRec: TopicStatRecord = existing
        ? {
            topicKey,
            topicName: topicName || existing.topicName,
            category,
            attempts: existing.attempts + 1,
            correctCount: existing.correctCount + correct,
            totalCount: existing.totalCount + total,
            lastPct: pct,
            bestPct: Math.max(existing.bestPct, pct),
            lastTestedAt: Date.now(),
          }
        : {
            topicKey,
            topicName,
            category,
            attempts: 1,
            correctCount: correct,
            totalCount: total,
            lastPct: pct,
            bestPct: pct,
            lastTestedAt: Date.now(),
          };
      const next = { ...prev, [topicKey]: nextRec };
      saveTopicStats(next);
      return next;
    });
  };

  const handleCompleteDailyStage = (
    stage: DailyTaskStage,
    correctCount: number,
    totalCount: number,
    totalStagesToday: number
  ) => {
    const pct = Math.round((correctCount / Math.max(1, totalCount)) * 100);
    const passed = pct >= stage.passPct;
    const now = Date.now();
    const todayKeyNow = toLocalDateKey(new Date());

    setDailyTasks((prev) => {
      const base: DailyTasksState =
        prev.dateKey === todayKeyNow
          ? prev
          : {
              dateKey: todayKeyNow,
              unlockedStageIndex: 0,
              stageProgress: {},
              completedDaysCount: prev.completedDaysCount,
            };

      const prevStage = base.stageProgress[stage.id];
      const updatedStageProgress: Record<string, DailyTaskStageProgress> = {
        ...base.stageProgress,
        [stage.id]: {
          stageId: stage.id,
          passed: Boolean(prevStage?.passed) || passed,
          bestPct: Math.max(prevStage?.bestPct ?? 0, pct),
          lastPct: pct,
          attempts: (prevStage?.attempts ?? 0) + 1,
          completedAt: passed ? now : prevStage?.completedAt,
        },
      };

      const stageIdx = Math.max(0, stage.order - 1);
      let nextUnlocked = base.unlockedStageIndex;
      if (passed && stageIdx >= base.unlockedStageIndex) {
        nextUnlocked = Math.min(totalStagesToday - 1, stageIdx + 1);
      }

      const requiredTarget = Math.min(5, totalStagesToday);
      const alreadyCountedToday =
        Object.values(base.stageProgress).filter((p) => p.passed).length >= requiredTarget;
      const passedAllToday =
        passed &&
        Object.values(updatedStageProgress).filter((p) => p.passed).length >= requiredTarget;

      const next: DailyTasksState = {
        dateKey: todayKeyNow,
        unlockedStageIndex: nextUnlocked,
        stageProgress: updatedStageProgress,
        completedDaysCount:
          passedAllToday && !alreadyCountedToday
            ? base.completedDaysCount + 1
            : base.completedDaysCount,
      };
      saveDailyTasksState(next);
      return next;
    });

    handleRecordTopicStat(
      stage.topicKey,
      stage.topicName,
      stage.category,
      correctCount,
      totalCount
    );
  };

  const handleFinishGame = (
    gameType: string,
    outcomes: Array<{ wordId?: string; wordText: string; isCorrect: boolean }>
  ): TestResultRecord => {
    const demotedWords: string[] = [];
    const promotedWords: string[] = [];

    setWords((prev) => {
      const outcomeByWordId = new Map<string, boolean>();
      const outcomeByText = new Map<string, boolean>();
      for (const o of outcomes) {
        if (o.wordId) outcomeByWordId.set(o.wordId, o.isCorrect);
        if (o.wordText) outcomeByText.set(o.wordText.toLowerCase(), o.isCorrect);
      }

      const next = prev.map((w) => {
        const matchedResult = outcomeByWordId.has(w.id)
          ? outcomeByWordId.get(w.id)
          : outcomeByText.get(w.word.toLowerCase());

        if (matchedResult === undefined) return w;

        const now = Date.now();
        if (matchedResult) {
          if (w.status === 'unknown') {
            promotedWords.push(w.word);
          }
          return {
            ...w,
            status: 'known' as WordStatus,
            correctCount: w.correctCount + 1,
            lastTestedAt: now,
            updatedAt: now,
          };
        } else {
          if (w.status === 'known') {
            demotedWords.push(w.word);
          }
          return {
            ...w,
            status: 'unknown' as WordStatus,
            wrongCount: w.wrongCount + 1,
            lastTestedAt: now,
            updatedAt: now,
          };
        }
      });

      saveWords(next);
      return next;
    });

    const record: TestResultRecord = {
      id: `res-${Date.now()}`,
      gameType,
      totalQuestions: outcomes.length,
      correctCount: outcomes.filter((o) => o.isCorrect).length,
      demotedWords,
      promotedWords,
      timestamp: Date.now(),
    };

    setHistory((prev) => {
      const next = [record, ...prev].slice(0, 50);
      saveHistory(next);
      return next;
    });

    return record;
  };

  const handleRecordMistakes = (newMistakes: MistakeRecord[]) => {
    if (!newMistakes.length) return;
    setMistakes((prev) => {
      const merged = mergeMistakes(prev, newMistakes);
      saveMistakes(merged);
      return merged;
    });
  };

  const handleClearMistake = (id: string) => {
    setMistakes((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveMistakes(next);
      return next;
    });
  };

  const handleClearAllMistakes = () => {
    setMistakes([]);
    saveMistakes([]);
  };

  const handleImportComplete = (payload: {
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
  }) => {
    const isMirror = payload.importMode === 'mirror';

    setWords(payload.nextWords);
    setTexts(payload.nextTexts);
    setGrammarQuestions(payload.nextGrammar);
    setChallengeTests(payload.nextChallengeTests);
    setChallengeAttempts(payload.nextChallengeAttempts);
    saveWords(payload.nextWords);
    saveTexts(payload.nextTexts);
    saveGrammarQuestions(payload.nextGrammar);
    saveChallengeTests(payload.nextChallengeTests);
    saveChallengeAttempts(payload.nextChallengeAttempts);

    if (isMirror) {
      if (payload.importedListeningItems?.length) {
        setListeningItems(payload.importedListeningItems);
        saveListeningItems(payload.importedListeningItems);
      }
      if (payload.importedWritingSubmissions !== undefined) {
        const nextW = payload.importedWritingSubmissions.slice(0, 60);
        setWritingSubmissions(nextW);
        saveWritingSubmissions(nextW);
      }
      if (payload.importedCefrExamPapers?.length) {
        setCefrExamPapers(payload.importedCefrExamPapers);
        saveCefrExamPapers(payload.importedCefrExamPapers);
      }
      if (payload.importedCefrExamAttempts !== undefined) {
        const nextA = payload.importedCefrExamAttempts.slice(0, 80);
        setCefrExamAttempts(nextA);
        saveCefrExamAttempts(nextA);
      }
      if (payload.importedHistory !== undefined) {
        setHistory(payload.importedHistory);
        saveHistory(payload.importedHistory);
      }
      if (payload.importedStudyTime) {
        setStudyTime(payload.importedStudyTime);
        saveStudyTime(payload.importedStudyTime);
      }
      if (payload.importedGrammarProgress) {
        setGrammarProgress(payload.importedGrammarProgress);
        saveGrammarProgress(payload.importedGrammarProgress);
      }
      if (payload.importedTopicStats) {
        setTopicStats(payload.importedTopicStats);
        saveTopicStats(payload.importedTopicStats);
      }
      if (payload.importedDailyTasks) {
        setDailyTasks(payload.importedDailyTasks);
        saveDailyTasksState(payload.importedDailyTasks);
      }
      if (payload.importedMistakes !== undefined) {
        const nextM = payload.importedMistakes.slice(0, 300);
        setMistakes(nextM);
        saveMistakes(nextM);
      }
      if (payload.importedToeflAttempts !== undefined) {
        const nextT = payload.importedToeflAttempts.slice(0, 60);
        setToeflAttempts(nextT);
        saveToeflAttempts(nextT);
      }
      if (payload.importedReadingSpeedLogs !== undefined) {
        const nextR = payload.importedReadingSpeedLogs.slice(0, 80);
        setReadingSpeedLogs(nextR);
        saveReadingSpeedLogs(nextR);
      }
      if (payload.importedAdaptiveState) {
        setAdaptiveState(payload.importedAdaptiveState);
        saveAdaptiveState(payload.importedAdaptiveState);
      }
    } else {
      if (payload.importedListeningItems?.length) {
        setListeningItems((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [
            ...prev,
            ...payload.importedListeningItems!.filter((x) => !ids.has(x.id)),
          ];
          saveListeningItems(merged);
          return merged;
        });
      }
      if (payload.importedWritingSubmissions?.length) {
        setWritingSubmissions((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [
            ...payload.importedWritingSubmissions!.filter((x) => !ids.has(x.id)),
            ...prev,
          ].slice(0, 60);
          saveWritingSubmissions(merged);
          return merged;
        });
      }
      if (payload.importedCefrExamPapers?.length) {
        setCefrExamPapers((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [
            ...prev,
            ...payload.importedCefrExamPapers!.filter((x) => !ids.has(x.id)),
          ];
          saveCefrExamPapers(merged);
          return merged;
        });
      }
      if (payload.importedCefrExamAttempts?.length) {
        setCefrExamAttempts((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [
            ...payload.importedCefrExamAttempts!.filter((x) => !ids.has(x.id)),
            ...prev,
          ].slice(0, 80);
          saveCefrExamAttempts(merged);
          return merged;
        });
      }
      if (payload.importedHistory && payload.importedHistory.length > 0) {
        setHistory((prev) => {
          const merged = mergeTestHistory(prev, payload.importedHistory);
          saveHistory(merged);
          return merged;
        });
      }
      if (payload.importedStudyTime) {
        setStudyTime((prev) => {
          const merged = mergeStudyTimeData(prev, payload.importedStudyTime);
          saveStudyTime(merged);
          return merged;
        });
      }
      if (payload.importedGrammarProgress) {
        setGrammarProgress((prev) => {
          const merged = mergeGrammarProgressData(prev, payload.importedGrammarProgress);
          saveGrammarProgress(merged);
          return merged;
        });
      }
      if (payload.importedTopicStats) {
        setTopicStats((prev) => {
          const merged = mergeTopicStats(prev, payload.importedTopicStats);
          saveTopicStats(merged);
          return merged;
        });
      }
      if (payload.importedDailyTasks) {
        setDailyTasks((prev) => {
          const merged = mergeDailyTasksState(prev, payload.importedDailyTasks);
          saveDailyTasksState(merged);
          return merged;
        });
      }
      if (payload.importedMistakes?.length) {
        setMistakes((prev) => {
          const merged = mergeMistakes(prev, payload.importedMistakes);
          saveMistakes(merged);
          return merged;
        });
      }
      if (payload.importedToeflAttempts?.length) {
        setToeflAttempts((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [
            ...payload.importedToeflAttempts!.filter((x) => !ids.has(x.id)),
            ...prev,
          ].slice(0, 60);
          saveToeflAttempts(merged);
          return merged;
        });
      }
      if (payload.importedReadingSpeedLogs?.length) {
        setReadingSpeedLogs((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [
            ...payload.importedReadingSpeedLogs!.filter((x) => !ids.has(x.id)),
            ...prev,
          ].slice(0, 80);
          saveReadingSpeedLogs(merged);
          return merged;
        });
      }
      if (payload.importedAdaptiveState) {
        setAdaptiveState((prev) => {
          const merged: AdaptiveState = {
            ...prev,
            targetToeflBand: payload.importedAdaptiveState!.targetToeflBand || prev.targetToeflBand,
            streakDays: Math.max(prev.streakDays, payload.importedAdaptiveState!.streakDays || 0),
          };
          saveAdaptiveState(merged);
          return merged;
        });
      }
    }

    if (payload.importedPreferences) {
      const prefs = payload.importedPreferences;
      if (prefs.language === 'tk' || prefs.language === 'ru' || prefs.language === 'en') {
        setLanguage(prefs.language);
      }
      if (prefs.enGlossMode === 'tk' || prefs.enGlossMode === 'ru' || prefs.enGlossMode === 'en') {
        setEnGlossMode(prefs.enGlossMode);
      }
      if (prefs.enGamePromptLang === 'tk' || prefs.enGamePromptLang === 'ru') {
        setEnGamePromptLang(prefs.enGamePromptLang);
      }
      if (prefs.theme === 'dark' || prefs.theme === 'light') {
        setTheme(prefs.theme);
      }
      if (prefs.ollamaConfig && typeof prefs.ollamaConfig === 'object') {
        setOllamaConfig((prev) => ({
          ...prev,
          ...prefs.ollamaConfig,
        }));
      }
    }
  };

  const todayKey = toLocalDateKey(new Date());
  const todaySeconds = studyTime.dailySeconds[todayKey] ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      <Header
        lang={language}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Workspace utility bar: Online/Offline, Study Timer, Language Switcher, Ollama AI, 1-Click Offline, JSON Sync, PWA Install */}
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 pt-3 sm:pt-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-x-4 gap-y-1.5">
            <div className="flex items-center gap-1.5 sm:gap-2">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <span>{t.topbar.onlineMode}</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>{t.topbar.offlineMode}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              <span>
                {t.topbar.today}: {formatDuration(todaySeconds, language)} · {t.topbar.total}:{' '}
                {formatDuration(studyTime.totalSeconds, language)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact TK / RU / EN UI Language Switcher */}
            <div
              role="group"
              aria-label={t.topbar.langLabel}
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-[#131924]"
            >
              {LANGUAGES.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`rounded-md px-2.5 py-1.5 sm:px-2 sm:py-1 text-[11px] font-bold tracking-wide transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* When UI is English, let learner pick word gloss language: TK / RU / EN */}
            {language === 'en' && (
              <div
                role="group"
                aria-label={t.topbar.meaningLangLabel}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/5 px-1.5 py-0.5"
              >
                <span className="hidden sm:inline text-[10px] font-medium text-sky-700 dark:text-sky-300 pl-1">
                  {t.topbar.meaningLangLabel}:
                </span>
                {LANGUAGES.map((opt) => {
                  const active = enGlossMode === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setEnGlossMode(opt.code)}
                      className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick Ollama Gemma indicator/shortcut */}
            <button
              type="button"
              onClick={() => setActiveTab('sync')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 min-h-[34px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                ollamaConfig.enabled
                  ? 'border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232]'
              }`}
            >
              <Bot className="h-3.5 w-3.5 text-violet-500" />
              <span>
                {ollamaConfig.enabled
                  ? `${t.topbar.ollamaReady}: ${ollamaConfig.model}`
                  : t.topbar.ollamaSetup}
              </span>
            </button>

            {/* 1-Click Full Offline Bundle Export */}
            <button
              type="button"
              disabled={isQuickExporting}
              onClick={() => void handleQuickOneClickOfflineDownload()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 min-h-[34px] text-xs font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap dark:text-sky-300"
            >
              {isQuickExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{t.topbar.oneClickOfflineBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sync')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 min-h-[34px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'sync'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232]'
              }`}
            >
              <FileJson className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t.topbar.jsonSync}</span>
            </button>
            <PWAInstallButton
              lang={language}
              wordsCount={words.length}
              textsCount={texts.length}
            />
          </div>
        </div>
      </div>

      <main className="flex-1 px-3 py-4 sm:px-6 sm:py-6">
        {activeTab === 'home' && (
          <HomeDashboard
            lang={language}
            words={words}
            topicStats={topicStats}
            mistakes={mistakes}
            dailyTasks={dailyTasks}
            grammarProgress={grammarProgress}
            studyTime={studyTime}
            writingSubmissions={writingSubmissions}
            cefrExamAttempts={cefrExamAttempts}
            challengeAttempts={challengeAttempts}
            toeflAttempts={toeflAttempts}
            readingSpeedLogs={readingSpeedLogs}
            adaptiveState={adaptiveState}
            onNavigateTab={handleSelectTab}
            onUpdateTargetBand={handleUpdateTargetBand}
          />
        )}

        {activeTab === 'vocabulary' && (
          <VocabularyStudio
            lang={language}
            meaningLang={meaningLang}
            enGlossMode={enGlossMode}
            onChangeEnGlossMode={setEnGlossMode}
            isLocalizingWords={isLocalizingWords}
            onLocalizeMissingWords={() => void localizeMissingWords(true)}
            isFetchingImages={isFetchingImages}
            onFetchMissingImages={() => void handleFetchMissingImages()}
            words={words}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onAddWord={handleAddWord}
            onUpdateWord={handleUpdateWord}
            onToggleStatus={handleToggleWordStatus}
            onDeleteWord={handleDeleteWord}
            onOpenSync={() => handleSelectTab('sync')}
          />
        )}

        {activeTab === 'reader' && (
          <TextReaderStudio
            lang={language}
            meaningLang={meaningLang}
            enGlossMode={enGlossMode}
            onChangeEnGlossMode={setEnGlossMode}
            texts={texts}
            words={words}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onAddText={handleAddText}
            onUpdateText={handleUpdateText}
            onDeleteText={handleDeleteText}
            onAddWordFromReader={handleAddWord}
            onAddWordsBatch={handleAddWordsBatch}
            onRecordTopicResult={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
            onRecordReadingSpeed={handleRecordReadingSpeed}
          />
        )}

        {activeTab === 'grammar' && (
          <GrammarStudio
            lang={language}
            words={words}
            grammarProgress={grammarProgress}
            challengeTests={challengeTests}
            challengeAttempts={challengeAttempts}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onToggleUnitComplete={handleToggleUnitComplete}
            onRecordLevelExam={handleRecordLevelExam}
            onAddGrammarQuestions={handleAddGrammarQuestions}
            onAddChallengeTest={handleAddChallengeTest}
            onRecordChallengeAttempt={handleRecordChallengeAttempt}
            onRecordTopicStat={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'listening' && (
          <ListeningStudio
            lang={language}
            meaningLang={meaningLang}
            listeningItems={listeningItems}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onAddListeningItem={handleAddListeningItem}
            onRecordTopicResult={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'speaking' && (
          <SpeakingStudio
            lang={language}
            meaningLang={meaningLang}
            words={words}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onRecordTopicResult={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'writing' && (
          <WritingStudio
            lang={language}
            meaningLang={meaningLang}
            submissions={writingSubmissions}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onAddSubmission={handleAddWritingSubmission}
            onRecordTopicResult={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'exams' && (
          <ExamsStudio
            lang={language}
            meaningLang={meaningLang}
            papers={cefrExamPapers}
            attempts={cefrExamAttempts}
            toeflAttempts={toeflAttempts}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onAddPaper={handleAddCefrExamPaper}
            onRecordAttempt={handleRecordCefrExamAttempt}
            onRecordToeflAttempt={handleRecordToeflAttempt}
            onRecordTopicResult={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'games' && (
          <GamesStudio
            lang={language}
            gamePromptLang={gamePromptLang}
            onChangeGamePromptLang={setEnGamePromptLang}
            words={words}
            texts={texts}
            grammarQuestions={grammarQuestions}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onAddGrammarQuestions={handleAddGrammarQuestions}
            onFinishGame={handleFinishGame}
            onRecordTopicStat={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'tasks' && (
          <DailyTasksStudio
            lang={language}
            gamePromptLang={gamePromptLang}
            onChangeGamePromptLang={setEnGamePromptLang}
            words={words}
            grammarQuestions={grammarQuestions}
            dailyTasks={dailyTasks}
            topicStats={topicStats}
            isOnline={isOnline}
            canUseAi={canUseAi}
            onCompleteStage={handleCompleteDailyStage}
            onRecordTopicStat={handleRecordTopicStat}
            onRecordMistakes={handleRecordMistakes}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            lang={language}
            meaningLang={meaningLang}
            words={words}
            texts={texts}
            listeningItems={listeningItems}
            writingSubmissions={writingSubmissions}
            cefrExamPapers={cefrExamPapers}
            cefrExamAttempts={cefrExamAttempts}
            toeflAttempts={toeflAttempts}
            readingSpeedLogs={readingSpeedLogs}
            adaptiveState={adaptiveState}
            dailyTasks={dailyTasks}
            mistakes={mistakes}
            history={history}
            studyTime={studyTime}
            grammarProgress={grammarProgress}
            challengeAttempts={challengeAttempts}
            topicStats={topicStats}
            canUseAi={canUseAi}
            onClearMistake={handleClearMistake}
            onClearAllMistakes={handleClearAllMistakes}
            onResolveMistakeCategory={handleResolveMistakeCategory}
            onGoToGames={() => handleSelectTab('games')}
            onGoToGrammar={() => handleSelectTab('grammar')}
            onGoToTasks={() => handleSelectTab('tasks')}
          />
        )}

        {activeTab === 'sync' && (
          <JsonSyncPanel
            lang={language}
            isOnline={isOnline}
            canUseAi={canUseAi}
            ollamaConfig={ollamaConfig}
            onChangeOllamaConfig={setOllamaConfig}
            words={words}
            texts={texts}
            listeningItems={listeningItems}
            writingSubmissions={writingSubmissions}
            cefrExamPapers={cefrExamPapers}
            cefrExamAttempts={cefrExamAttempts}
            toeflAttempts={toeflAttempts}
            readingSpeedLogs={readingSpeedLogs}
            grammarQuestions={grammarQuestions}
            challengeTests={challengeTests}
            challengeAttempts={challengeAttempts}
            testHistory={history}
            studyTime={studyTime}
            grammarProgress={grammarProgress}
            topicStats={topicStats}
            dailyTasks={dailyTasks}
            mistakes={mistakes}
            adaptiveState={adaptiveState}
            backupSnapshots={backupSnapshots}
            preferences={{
              language,
              enGlossMode,
              enGamePromptLang,
              theme,
              ollamaConfig,
            }}
            onAddWordsBatch={handleAddWordsBatch}
            onSaveBackupSnapshot={handleSaveBackupSnapshot}
            onPrepareAllMultilang={prepareAllMultilangForSync}
            onImportComplete={handleImportComplete}
          />
        )}
      </main>
    </div>
  );
}

