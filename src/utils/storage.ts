import {
  AnalyzedText,
  AppLanguage,
  CEFRLevel,
  DailyTasksState,
  DilciSyncBundle,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarProgressData,
  GrammarQuestion,
  SentencePair,
  StudyTimeData,
  SyncPreferences,
  TestResultRecord,
  TopicStatRecord,
  VocabWord,
  WordGlossaryEntry,
} from '../types';
import {
  OFFLINE_EN_GLOSS,
  OFFLINE_RU_GLOSS,
  STARTER_TEXT_TRANSLATIONS,
} from '../i18n/offlineGlosses';
import {
  OFFLINE_CORE_GLOSSARY,
  STARTER_GRAMMAR_QUESTIONS,
  STARTER_TEXTS,
  STARTER_WORDS,
} from '../data/starterData';
import { STARTER_CHALLENGE_TESTS } from '../data/starterChallengeTests';

const KEYS = {
  words: 'dilci_words_v1',
  texts: 'dilci_texts_v1',
  grammar: 'dilci_grammar_v1',
  history: 'dilci_history_v1',
  theme: 'dilci_theme',
  language: 'dilci_lang_v1',
  studyTime: 'dilci_study_time_v1',
  grammarProgress: 'dilci_grammar_progress_v1',
  challengeTests: 'dilci_challenge_tests_v1',
  challengeAttempts: 'dilci_challenge_attempts_v1',
  topicStats: 'dilci_topic_stats_v1',
  dailyTasks: 'dilci_daily_tasks_v1',
  enGlossMode: 'dilci_en_gloss_mode_v1',
  enGamePromptLang: 'dilci_en_game_prompt_lang_v1',
};

export function toLocalDateKey(ts: number | Date): string {
  const d = ts instanceof Date ? ts : new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDurationTk(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hours > 0) {
    return `${hours} sag ${mins} min`;
  }
  return `${mins} min`;
}

export function inferHeuristicCefrLevel(word: string): CEFRLevel {
  const lower = word.toLowerCase().trim();
  const starterMatch = STARTER_WORDS.find((s) => s.word.toLowerCase() === lower);
  if (starterMatch) return starterMatch.level;
  if (lower.length <= 4) return 'A1';
  if (lower.length <= 6) return 'A2';
  if (lower.length <= 8) return 'B1';
  if (lower.length <= 10) return 'B2';
  return 'C1';
}

function normalizeCefr(val: unknown, fallbackWord = ''): CEFRLevel {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'A1' || s === 'A2' || s === 'B1' || s === 'B2' || s === 'C1' || s === 'C2') {
    return s;
  }
  return inferHeuristicCefrLevel(fallbackWord);
}

export function enrichWordOfflineTranslations(w: VocabWord): VocabWord {
  const key = w.word.toLowerCase().trim();
  const coreEntry = OFFLINE_CORE_GLOSSARY[key];
  const nextTk = w.turkmenTranslation?.trim() || coreEntry?.tk || w.turkmenTranslation;
  const nextRu =
    w.russianTranslation?.trim() ||
    OFFLINE_RU_GLOSS[key] ||
    coreEntry?.ru ||
    undefined;
  const nextEn =
    w.englishDefinition?.trim() ||
    OFFLINE_EN_GLOSS[key] ||
    coreEntry?.en ||
    undefined;
  const nextExamples = Array.isArray(w.examples)
    ? w.examples.map((ex) => ({
        en: ex.en,
        tk: ex.tk || '',
        ru: ex.ru?.trim() || undefined,
      }))
    : [];

  return {
    ...w,
    turkmenTranslation: nextTk,
    russianTranslation: nextRu,
    englishDefinition: nextEn,
    examples: nextExamples,
  };
}

export function enrichTextOfflineTranslations(text: AnalyzedText): AnalyzedText {
  const starter = STARTER_TEXT_TRANSLATIONS[text.id];
  const nextGlossary: Record<string, WordGlossaryEntry> = { ...(text.glossary || {}) };

  for (const [rawKey, entry] of Object.entries(nextGlossary)) {
    const keyLower = rawKey.toLowerCase().trim();
    const lemmaLower = (entry.lemma || '').toLowerCase().trim();
    const core = OFFLINE_CORE_GLOSSARY[keyLower] || OFFLINE_CORE_GLOSSARY[lemmaLower];
    const ruFallback =
      entry.ru?.trim() ||
      OFFLINE_RU_GLOSS[keyLower] ||
      OFFLINE_RU_GLOSS[lemmaLower] ||
      core?.ru;
    const enFallback =
      entry.en?.trim() ||
      OFFLINE_EN_GLOSS[keyLower] ||
      OFFLINE_EN_GLOSS[lemmaLower] ||
      core?.en;
    const tkFallback = entry.tk?.trim() || core?.tk || '';

    nextGlossary[rawKey] = {
      ...entry,
      tk: tkFallback,
      ru: ruFallback || undefined,
      en: enFallback || undefined,
    };
  }

  const nextSentences: SentencePair[] = (text.sentences || []).map((s, idx) => ({
    ...s,
    tk: s.tk || '',
    ru: s.ru?.trim() || starter?.ruSentences?.[idx] || undefined,
  }));

  return {
    ...text,
    fullTranslationRu:
      text.fullTranslationRu?.trim() || starter?.ruFull || undefined,
    fullTranslationEn:
      text.fullTranslationEn?.trim() || starter?.enFull || undefined,
    sentences: nextSentences,
    glossary: nextGlossary,
  };
}

export function loadWords(): VocabWord[] {
  try {
    const raw = localStorage.getItem(KEYS.words);
    if (!raw) {
      localStorage.setItem(KEYS.words, JSON.stringify(STARTER_WORDS));
      return STARTER_WORDS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return STARTER_WORDS;

    const starterById = new Map(STARTER_WORDS.map((s) => [s.id, s]));
    const starterByWord = new Map(STARTER_WORDS.map((s) => [s.word.toLowerCase().trim(), s]));

    let changed = false;
    const hydrated = parsed.map((w) => {
      const starter =
        starterById.get(String(w?.id || '')) ||
        starterByWord.get(String(w?.word || '').toLowerCase().trim());
      const level = normalizeCefr(w?.level, String(w?.word ?? ''));
      const baseWord: VocabWord = starter
        ? {
            ...w,
            level,
            russianTranslation: w?.russianTranslation || starter.russianTranslation,
            englishDefinition: w?.englishDefinition || starter.englishDefinition,
            examples: (Array.isArray(w?.examples) && w.examples.length > 0
              ? w.examples
              : starter.examples
            ).map((ex: { en?: string; tk?: string; ru?: string }, idx: number) => ({
              en: ex?.en || starter.examples[idx]?.en || '',
              tk: ex?.tk || starter.examples[idx]?.tk || '',
              ru: ex?.ru || starter.examples[idx]?.ru,
            })),
          }
        : { ...w, level };

      const enriched = enrichWordOfflineTranslations(baseWord);
      if (
        enriched.russianTranslation !== w?.russianTranslation ||
        enriched.englishDefinition !== w?.englishDefinition ||
        enriched.examples.some((ex, idx) => ex.ru !== w?.examples?.[idx]?.ru)
      ) {
        changed = true;
      }
      return enriched;
    });

    if (changed) {
      try {
        localStorage.setItem(KEYS.words, JSON.stringify(hydrated));
      } catch {
        // ignore quota errors
      }
    }

    return hydrated;
  } catch {
    return STARTER_WORDS;
  }
}

export function saveWords(words: VocabWord[]): void {
  localStorage.setItem(KEYS.words, JSON.stringify(words));
}

export function loadTexts(): AnalyzedText[] {
  try {
    const raw = localStorage.getItem(KEYS.texts);
    if (!raw) {
      localStorage.setItem(KEYS.texts, JSON.stringify(STARTER_TEXTS));
      return STARTER_TEXTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return STARTER_TEXTS;

    const starterById = new Map(STARTER_TEXTS.map((t) => [t.id, t]));
    let changed = false;

    const hydrated = parsed.map((t: AnalyzedText) => {
      const starter = starterById.get(t.id);
      const baseText: AnalyzedText = starter
        ? {
            ...t,
            fullTranslationRu: t.fullTranslationRu || starter.fullTranslationRu,
            fullTranslationEn: t.fullTranslationEn || starter.fullTranslationEn,
            sentences: (t.sentences || []).map((s, idx) => ({
              ...s,
              ru: s.ru || starter.sentences[idx]?.ru,
            })),
            glossary: (() => {
              const gMap = { ...(t.glossary || {}) };
              for (const [k, sEntry] of Object.entries(starter.glossary || {})) {
                const cur = gMap[k];
                gMap[k] = cur
                  ? { ...cur, ru: cur.ru || sEntry.ru, en: cur.en || sEntry.en }
                  : sEntry;
              }
              return gMap;
            })(),
          }
        : t;

      const enriched = enrichTextOfflineTranslations(baseText);
      if (
        enriched.fullTranslationRu !== t.fullTranslationRu ||
        enriched.fullTranslationEn !== t.fullTranslationEn ||
        enriched.sentences.some((s, idx) => s.ru !== t.sentences?.[idx]?.ru)
      ) {
        changed = true;
      }
      return enriched;
    });

    if (changed) {
      try {
        localStorage.setItem(KEYS.texts, JSON.stringify(hydrated));
      } catch {
        // ignore quota errors
      }
    }

    return hydrated;
  } catch {
    return STARTER_TEXTS;
  }
}

export function saveTexts(texts: AnalyzedText[]): void {
  localStorage.setItem(KEYS.texts, JSON.stringify(texts));
}

export function loadGrammarQuestions(): GrammarQuestion[] {
  try {
    const raw = localStorage.getItem(KEYS.grammar);
    if (!raw) {
      localStorage.setItem(KEYS.grammar, JSON.stringify(STARTER_GRAMMAR_QUESTIONS));
      return STARTER_GRAMMAR_QUESTIONS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : STARTER_GRAMMAR_QUESTIONS;
  } catch {
    return STARTER_GRAMMAR_QUESTIONS;
  }
}

export function saveGrammarQuestions(questions: GrammarQuestion[]): void {
  localStorage.setItem(KEYS.grammar, JSON.stringify(questions));
}

export function loadHistory(): TestResultRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(records: TestResultRecord[]): void {
  localStorage.setItem(KEYS.history, JSON.stringify(records));
}

export function mergeTestHistory(
  current: TestResultRecord[],
  incoming?: TestResultRecord[]
): TestResultRecord[] {
  if (!incoming || incoming.length === 0) return current;
  const byId = new Map<string, TestResultRecord>();
  for (const r of current) {
    if (r?.id) byId.set(r.id, r);
  }
  for (const r of incoming) {
    if (r?.id && !byId.has(r.id)) {
      byId.set(r.id, r);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 120);
}

export function loadStudyTime(): StudyTimeData {
  try {
    const raw = localStorage.getItem(KEYS.studyTime);
    if (!raw) return { totalSeconds: 0, dailySeconds: {} };
    const parsed = JSON.parse(raw);
    return {
      totalSeconds: typeof parsed?.totalSeconds === 'number' ? parsed.totalSeconds : 0,
      dailySeconds:
        parsed?.dailySeconds && typeof parsed.dailySeconds === 'object'
          ? parsed.dailySeconds
          : {},
    };
  } catch {
    return { totalSeconds: 0, dailySeconds: {} };
  }
}

export function saveStudyTime(data: StudyTimeData): void {
  localStorage.setItem(KEYS.studyTime, JSON.stringify(data));
}

export function loadGrammarProgress(): GrammarProgressData {
  try {
    const raw = localStorage.getItem(KEYS.grammarProgress);
    if (!raw) {
      return { completedUnits: [], levelResults: {}, estimatedLevel: 'A1' };
    }
    const parsed = JSON.parse(raw);
    return {
      completedUnits: Array.isArray(parsed?.completedUnits) ? parsed.completedUnits : [],
      levelResults:
        parsed?.levelResults && typeof parsed.levelResults === 'object'
          ? parsed.levelResults
          : {},
      estimatedLevel:
        parsed?.estimatedLevel === 'A2' ||
        parsed?.estimatedLevel === 'B1' ||
        parsed?.estimatedLevel === 'B2'
          ? parsed.estimatedLevel
          : 'A1',
    };
  } catch {
    return { completedUnits: [], levelResults: {}, estimatedLevel: 'A1' };
  }
}

export function saveGrammarProgress(data: GrammarProgressData): void {
  localStorage.setItem(KEYS.grammarProgress, JSON.stringify(data));
}

function getChallengePromptSignature(test: Pick<GrammarChallengeTest, 'unitId' | 'difficulty' | 'sections'>): string {
  const prompts = (test.sections || [])
    .flatMap((s) => (s.items || []).map((it) => String(it.prompt || '').trim().toLowerCase()))
    .join('|');
  return `${test.unitId}::${test.difficulty}::${prompts}`;
}

export function loadChallengeTests(): GrammarChallengeTest[] {
  try {
    const raw = localStorage.getItem(KEYS.challengeTests);
    if (!raw) {
      localStorage.setItem(KEYS.challengeTests, JSON.stringify(STARTER_CHALLENGE_TESTS));
      return STARTER_CHALLENGE_TESTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return STARTER_CHALLENGE_TESTS;
    const byId = new Set(parsed.map((t: GrammarChallengeTest) => t.id));
    const merged = [...parsed];
    for (const starter of STARTER_CHALLENGE_TESTS) {
      if (!byId.has(starter.id)) {
        merged.push(starter);
      }
    }
    return merged;
  } catch {
    return STARTER_CHALLENGE_TESTS;
  }
}

export function saveChallengeTests(tests: GrammarChallengeTest[]): void {
  localStorage.setItem(KEYS.challengeTests, JSON.stringify(tests));
}

export function loadChallengeAttempts(): GrammarChallengeAttempt[] {
  try {
    const raw = localStorage.getItem(KEYS.challengeAttempts);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChallengeAttempts(attempts: GrammarChallengeAttempt[]): void {
  localStorage.setItem(KEYS.challengeAttempts, JSON.stringify(attempts));
}

export function mergeStudyTimeData(
  current: StudyTimeData,
  incoming?: StudyTimeData
): StudyTimeData {
  if (!incoming) return current;
  const mergedDaily: Record<string, number> = { ...current.dailySeconds };
  for (const [day, secs] of Object.entries(incoming.dailySeconds || {})) {
    if (typeof secs === 'number' && secs > 0) {
      mergedDaily[day] = Math.max(mergedDaily[day] ?? 0, secs);
    }
  }
  const summedDaily = Object.values(mergedDaily).reduce((acc, s) => acc + s, 0);
  return {
    totalSeconds: Math.max(current.totalSeconds, incoming.totalSeconds || 0, summedDaily),
    dailySeconds: mergedDaily,
  };
}

const CEFR_RANK: Record<GrammarProgressData['estimatedLevel'], number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
};

export function mergeGrammarProgressData(
  current: GrammarProgressData,
  incoming?: GrammarProgressData
): GrammarProgressData {
  if (!incoming) return current;
  const completedSet = new Set<string>([
    ...(current.completedUnits || []),
    ...(incoming.completedUnits || []),
  ]);
  const levelResults = { ...current.levelResults };
  for (const [examId, res] of Object.entries(incoming.levelResults || {})) {
    const existing = levelResults[examId];
    if (!existing || res.score > existing.score || res.timestamp > existing.timestamp) {
      levelResults[examId] = res;
    }
  }
  const incLevel = incoming.estimatedLevel;
  const estimatedLevel =
    incLevel && CEFR_RANK[incLevel] > CEFR_RANK[current.estimatedLevel]
      ? incLevel
      : current.estimatedLevel;

  return {
    completedUnits: Array.from(completedSet),
    levelResults,
    estimatedLevel,
  };
}

export function loadTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(KEYS.theme);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: 'dark' | 'light'): void {
  localStorage.setItem(KEYS.theme, theme);
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export function loadLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(KEYS.language);
    if (saved === 'ru' || saved === 'en' || saved === 'tk') return saved;
    return 'tk';
  } catch {
    return 'tk';
  }
}

export function saveLanguage(lang: AppLanguage): void {
  try {
    localStorage.setItem(KEYS.language, lang);
    document.documentElement.lang = lang;
  } catch {
    // ignore storage quota errors
  }
}

export function loadEnGlossMode(): AppLanguage {
  try {
    const saved = localStorage.getItem(KEYS.enGlossMode);
    if (saved === 'tk' || saved === 'ru' || saved === 'en') return saved;
    return 'tk';
  } catch {
    return 'tk';
  }
}

export function saveEnGlossMode(mode: AppLanguage): void {
  try {
    localStorage.setItem(KEYS.enGlossMode, mode);
  } catch {
    // ignore storage quota errors
  }
}

export function loadEnGamePromptLang(): 'tk' | 'ru' {
  try {
    const saved = localStorage.getItem(KEYS.enGamePromptLang);
    if (saved === 'ru' || saved === 'tk') return saved;
    return 'tk';
  } catch {
    return 'tk';
  }
}

export function saveEnGamePromptLang(lang: 'tk' | 'ru'): void {
  try {
    localStorage.setItem(KEYS.enGamePromptLang, lang);
  } catch {
    // ignore storage quota errors
  }
}

export function loadTopicStats(): Record<string, TopicStatRecord> {
  try {
    const raw = localStorage.getItem(KEYS.topicStats);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTopicStats(stats: Record<string, TopicStatRecord>): void {
  localStorage.setItem(KEYS.topicStats, JSON.stringify(stats));
}

export function mergeTopicStats(
  current: Record<string, TopicStatRecord>,
  incoming?: Record<string, TopicStatRecord>
): Record<string, TopicStatRecord> {
  if (!incoming) return current;
  const merged: Record<string, TopicStatRecord> = { ...current };
  for (const [k, rec] of Object.entries(incoming)) {
    if (!rec || typeof rec !== 'object') continue;
    const prev = merged[k];
    if (!prev || rec.lastTestedAt > prev.lastTestedAt) {
      merged[k] = {
        ...rec,
        attempts: Math.max(prev?.attempts ?? 0, rec.attempts || 0),
        bestPct: Math.max(prev?.bestPct ?? 0, rec.bestPct || 0),
      };
    }
  }
  return merged;
}

export function createFreshDailyTasksState(
  dateKey: string,
  completedDaysCount = 0
): DailyTasksState {
  return {
    dateKey,
    unlockedStageIndex: 0,
    stageProgress: {},
    completedDaysCount,
  };
}

export function loadDailyTasksState(): DailyTasksState {
  const today = toLocalDateKey(new Date());
  try {
    const raw = localStorage.getItem(KEYS.dailyTasks);
    if (!raw) return createFreshDailyTasksState(today, 0);
    const parsed = JSON.parse(raw) as Partial<DailyTasksState>;
    if (!parsed || typeof parsed !== 'object') {
      return createFreshDailyTasksState(today, 0);
    }
    if (parsed.dateKey !== today) {
      // New day: preserve completedDaysCount and reset today's sequential stages
      const fresh = createFreshDailyTasksState(today, parsed.completedDaysCount || 0);
      localStorage.setItem(KEYS.dailyTasks, JSON.stringify(fresh));
      return fresh;
    }
    return {
      dateKey: parsed.dateKey || today,
      unlockedStageIndex: typeof parsed.unlockedStageIndex === 'number' ? parsed.unlockedStageIndex : 0,
      stageProgress:
        parsed.stageProgress && typeof parsed.stageProgress === 'object'
          ? parsed.stageProgress
          : {},
      completedDaysCount: typeof parsed.completedDaysCount === 'number' ? parsed.completedDaysCount : 0,
    };
  } catch {
    return createFreshDailyTasksState(today, 0);
  }
}

export function saveDailyTasksState(state: DailyTasksState): void {
  localStorage.setItem(KEYS.dailyTasks, JSON.stringify(state));
}

export function mergeDailyTasksState(
  current: DailyTasksState,
  incoming?: DailyTasksState
): DailyTasksState {
  if (!incoming) return current;
  if (incoming.dateKey !== current.dateKey) {
    return {
      ...current,
      completedDaysCount: Math.max(current.completedDaysCount, incoming.completedDaysCount || 0),
    };
  }
  const mergedProgress = { ...current.stageProgress };
  for (const [k, v] of Object.entries(incoming.stageProgress || {})) {
    const prev = mergedProgress[k];
    if (!prev || v.bestPct > prev.bestPct || (v.passed && !prev.passed)) {
      mergedProgress[k] = v;
    }
  }
  return {
    dateKey: current.dateKey,
    unlockedStageIndex: Math.max(current.unlockedStageIndex, incoming.unlockedStageIndex || 0),
    stageProgress: mergedProgress,
    completedDaysCount: Math.max(current.completedDaysCount, incoming.completedDaysCount || 0),
  };
}

export function normalizePdfText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/-\n([a-zA-Z])/g, '$1')
    .replace(/([^\.\!\?\:\n])\n([a-z0-9])/g, '$1 $2')
    .replace(/\n{2,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function splitSentencesFallback(text: string): string[] {
  const cleaned = normalizePdfText(text);
  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?]+(?:[.!?]+["']?|$)/g);
  return (matches ?? [cleaned]).map((s) => s.trim()).filter(Boolean);
}

export function normalizeAnswerForOfflineMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/i'm/g, 'i am')
    .replace(/you're/g, 'you are')
    .replace(/we're/g, 'we are')
    .replace(/they're/g, 'they are')
    .replace(/he's/g, 'he is')
    .replace(/she's/g, 'she is')
    .replace(/it's/g, 'it is')
    .replace(/we'll/g, 'we will')
    .replace(/i'll/g, 'i will')
    .replace(/don't/g, 'do not')
    .replace(/doesn't/g, 'does not')
    .replace(/didn't/g, 'did not')
    .replace(/can't/g, 'cannot')
    .replace(/won't/g, 'will not')
    .replace(/[.,!?;:"'()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractUniqueWordTokens(text: string): string[] {
  const matches = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const norm = m.toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '');
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      result.push(norm);
    }
  }
  return result;
}

export function getWordStemCandidates(bare: string): string[] {
  const list: string[] = [];
  const baseNoContraction = bare.replace(/('s|'re|'ve|'ll|'d|n't|'m)$/i, '');
  if (baseNoContraction && baseNoContraction !== bare) {
    list.push(baseNoContraction);
  }
  if (bare.endsWith('ies') && bare.length > 4) list.push(`${bare.slice(0, -3)}y`);
  if (bare.endsWith('ied') && bare.length > 4) list.push(`${bare.slice(0, -3)}y`);
  if (bare.endsWith('ves') && bare.length > 4) {
    list.push(`${bare.slice(0, -3)}f`);
    list.push(`${bare.slice(0, -3)}fe`);
  }
  if (bare.endsWith('es') && bare.length > 3) list.push(bare.slice(0, -2));
  if (bare.endsWith('s') && bare.length > 2) list.push(bare.slice(0, -1));
  if (bare.endsWith('ed') && bare.length > 3) {
    const base = bare.slice(0, -2);
    list.push(base);
    list.push(bare.slice(0, -1));
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      list.push(base.slice(0, -1));
    }
  }
  if (bare.endsWith('ing') && bare.length > 4) {
    const base = bare.slice(0, -3);
    list.push(base);
    list.push(`${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      list.push(base.slice(0, -1));
    }
  }
  if (bare.endsWith('er') && bare.length > 3) {
    const base = bare.slice(0, -2);
    list.push(base);
    list.push(`${base}e`);
  }
  if (bare.endsWith('est') && bare.length > 4) {
    const base = bare.slice(0, -3);
    list.push(base);
    list.push(`${base}e`);
  }
  if (bare.endsWith('ly') && bare.length > 4) {
    list.push(bare.slice(0, -2));
  }
  return list.filter((s) => s.length >= 2);
}

export function resolveGlossaryEntry(
  cleanKey: string,
  textGlossary?: Record<string, WordGlossaryEntry>,
  wordLookupIndex?: Map<string, VocabWord>
): WordGlossaryEntry | null {
  const bare = cleanKey.toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '');
  if (!bare) return null;

  const fromVocab = (w: VocabWord): WordGlossaryEntry => ({
    word: w.word,
    lemma: w.word,
    partOfSpeech: w.partOfSpeech,
    level: w.level,
    tk: w.turkmenTranslation,
    ru: w.russianTranslation,
    en: w.englishDefinition,
    transcription: w.transcription,
    phoneticGuide: w.phoneticGuide,
    exampleEn: w.examples[0]?.en,
    exampleTk: w.examples[0]?.tk,
  });

  if (textGlossary && textGlossary[bare]?.tk) {
    return textGlossary[bare];
  }
  const savedDirect = wordLookupIndex?.get(bare);
  if (savedDirect?.turkmenTranslation) {
    return fromVocab(savedDirect);
  }
  if (OFFLINE_CORE_GLOSSARY[bare]?.tk) {
    return OFFLINE_CORE_GLOSSARY[bare];
  }

  for (const stem of getWordStemCandidates(bare)) {
    if (textGlossary && textGlossary[stem]?.tk) return textGlossary[stem];
    const stemSaved = wordLookupIndex?.get(stem);
    if (stemSaved?.turkmenTranslation) return fromVocab(stemSaved);
    if (OFFLINE_CORE_GLOSSARY[stem]?.tk) return OFFLINE_CORE_GLOSSARY[stem];
  }

  return null;
}

export interface GlossaryExtractResult {
  created: VocabWord[];
  untranslatedTokens: string[];
}

// Extract EVERY unique word token from the analyzed passage and convert new ones into VocabWords,
// skipping words already present in existingWords (by surface token or lemma, case-insensitive).
export function glossaryEntriesToVocabWords(
  text: AnalyzedText,
  existingWords: VocabWord[]
): GlossaryExtractResult {
  const wordLookupIndex = new Map<string, VocabWord>();
  const existingSet = new Set<string>();
  for (const w of existingWords) {
    const key = w.word.toLowerCase().trim();
    if (key) {
      wordLookupIndex.set(key, w);
      existingSet.add(key);
    }
  }

  const combinedText = `${text.sentences.map((s) => s.en).join(' ')} ${text.rawText || ''}`;
  const passageTokens = extractUniqueWordTokens(combinedText);
  const glossaryKeys = Object.keys(text.glossary || {}).map((k) =>
    k.toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '').trim()
  );
  const allTokens = Array.from(new Set([...passageTokens, ...glossaryKeys])).filter(Boolean);

  const addedInBatch = new Set<string>();
  const created: VocabWord[] = [];
  const untranslatedTokens: string[] = [];
  const now = Date.now();
  let counter = 0;

  for (const token of allTokens) {
    const entry = resolveGlossaryEntry(token, text.glossary, wordLookupIndex);
    const rawLemma = String(entry?.lemma || '').trim();
    const useTokenAsHeadword =
      !rawLemma || rawLemma.includes(' ') || entry?.partOfSpeech === 'gysgaltma';
    const candidate = useTokenAsHeadword ? token : rawLemma;
    const lowerCandidate = candidate.toLowerCase().trim();

    if (!lowerCandidate) continue;
    if (
      existingSet.has(lowerCandidate) ||
      existingSet.has(token) ||
      addedInBatch.has(lowerCandidate) ||
      addedInBatch.has(token)
    ) {
      continue;
    }

    if (!entry?.tk || !entry.tk.trim()) {
      untranslatedTokens.push(token);
      continue;
    }

    const matchingSentence = text.sentences.find((s) => {
      const lowerS = s.en.toLowerCase();
      return lowerS.includes(token) || lowerS.includes(lowerCandidate);
    });

    const examples = entry.exampleEn
      ? [{ en: entry.exampleEn, tk: entry.exampleTk || '', ru: matchingSentence?.ru }]
      : matchingSentence
      ? [{ en: matchingSentence.en, tk: matchingSentence.tk, ru: matchingSentence.ru }]
      : [];

    addedInBatch.add(lowerCandidate);
    addedInBatch.add(token);
    created.push({
      id: `w-${lowerCandidate.replace(/[^a-z0-9]+/g, '-')}-${now}-${counter++}`,
      word: candidate,
      partOfSpeech: entry.partOfSpeech || 'söz',
      level: normalizeCefr(entry.level, candidate),
      turkmenTranslation: entry.tk.trim(),
      russianTranslation: entry.ru?.trim() || undefined,
      englishDefinition: entry.en?.trim() || undefined,
      otherMeanings: [],
      transcription: entry.transcription || '',
      phoneticGuide: entry.phoneticGuide || '',
      examples,
      status: 'unknown',
      correctCount: 0,
      wrongCount: 0,
      createdAt: now + counter,
      updatedAt: now + counter,
      source: text.source || 'online',
    });
  }

  return { created, untranslatedTokens };
}

export function buildSyncBundle(options: {
  type: DilciSyncBundle['type'];
  words?: VocabWord[];
  texts?: AnalyzedText[];
  grammarQuestions?: GrammarQuestion[];
  challengeTests?: GrammarChallengeTest[];
  challengeAttempts?: GrammarChallengeAttempt[];
  testHistory?: TestResultRecord[];
  studyTime?: StudyTimeData;
  grammarProgress?: GrammarProgressData;
  topicStats?: Record<string, TopicStatRecord>;
  dailyTasks?: DailyTasksState;
  preferences?: SyncPreferences;
}): DilciSyncBundle {
  const enrichedWords = options.words
    ? options.words.map((w) => enrichWordOfflineTranslations(w))
    : undefined;
  const enrichedTexts = options.texts
    ? options.texts.map((t) => enrichTextOfflineTranslations(t))
    : undefined;

  return {
    dilciSync: 2,
    type: options.type,
    exportedAt: new Date().toISOString(),
    ...(enrichedWords ? { words: enrichedWords } : {}),
    ...(enrichedTexts ? { texts: enrichedTexts } : {}),
    ...(options.grammarQuestions ? { grammarQuestions: options.grammarQuestions } : {}),
    ...(options.challengeTests ? { challengeTests: options.challengeTests } : {}),
    ...(options.challengeAttempts ? { challengeAttempts: options.challengeAttempts } : {}),
    ...(options.testHistory ? { testHistory: options.testHistory } : {}),
    ...(options.studyTime ? { studyTime: options.studyTime } : {}),
    ...(options.grammarProgress ? { grammarProgress: options.grammarProgress } : {}),
    ...(options.topicStats ? { topicStats: options.topicStats } : {}),
    ...(options.dailyTasks ? { dailyTasks: options.dailyTasks } : {}),
    ...(options.preferences ? { preferences: options.preferences } : {}),
  };
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function normalizeImportedWord(raw: Partial<VocabWord>): VocabWord | null {
  const wordStr = String(raw.word ?? '').trim();
  if (!wordStr) return null;
  const now = Date.now();
  const base: VocabWord = {
    id: raw.id || `w-${wordStr.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
    word: wordStr,
    partOfSpeech: raw.partOfSpeech || 'söz',
    level: normalizeCefr(raw.level, wordStr),
    turkmenTranslation: raw.turkmenTranslation || '',
    russianTranslation: raw.russianTranslation || undefined,
    englishDefinition: raw.englishDefinition || undefined,
    otherMeanings: Array.isArray(raw.otherMeanings) ? raw.otherMeanings : [],
    transcription: raw.transcription || '',
    phoneticGuide: raw.phoneticGuide || '',
    pronunciationNote: raw.pronunciationNote || '',
    examples: Array.isArray(raw.examples) ? raw.examples : [],
    status: raw.status === 'known' ? 'known' : 'unknown',
    correctCount: typeof raw.correctCount === 'number' ? raw.correctCount : 0,
    wrongCount: typeof raw.wrongCount === 'number' ? raw.wrongCount : 0,
    lastTestedAt: raw.lastTestedAt,
    createdAt: raw.createdAt || now,
    updatedAt: now,
    source: 'imported',
  };
  return enrichWordOfflineTranslations(base);
}

function normalizeImportedText(raw: Partial<AnalyzedText>): AnalyzedText | null {
  if (!raw.rawText || !Array.isArray(raw.sentences)) return null;
  const now = Date.now();
  const base: AnalyzedText = {
    id: raw.id || `t-${now}`,
    title: raw.title || 'Import edilen tekst',
    rawText: raw.rawText,
    fullTranslation: raw.fullTranslation || '',
    fullTranslationRu: raw.fullTranslationRu || undefined,
    fullTranslationEn: raw.fullTranslationEn || undefined,
    sentences: raw.sentences,
    glossary: raw.glossary && typeof raw.glossary === 'object' ? raw.glossary : {},
    createdAt: raw.createdAt || now,
    source: 'imported',
  };
  return enrichTextOfflineTranslations(base);
}

function mergeTwoTexts(existing: AnalyzedText, incoming: AnalyzedText): AnalyzedText {
  const mergedSentences: SentencePair[] = (
    incoming.sentences.length >= existing.sentences.length
      ? incoming.sentences
      : existing.sentences
  ).map((s, idx) => {
    const a = existing.sentences[idx];
    const b = incoming.sentences[idx];
    return {
      en: b?.en || a?.en || s.en,
      tk: b?.tk || a?.tk || '',
      ru: b?.ru || a?.ru || undefined,
    };
  });

  const mergedGlossary: Record<string, WordGlossaryEntry> = { ...(existing.glossary || {}) };
  for (const [key, incEntry] of Object.entries(incoming.glossary || {})) {
    const cur = mergedGlossary[key];
    if (!cur) {
      mergedGlossary[key] = incEntry;
    } else {
      mergedGlossary[key] = {
        ...cur,
        ...incEntry,
        tk: incEntry.tk || cur.tk,
        ru: incEntry.ru || cur.ru,
        en: incEntry.en || cur.en,
        transcription: incEntry.transcription || cur.transcription,
        phoneticGuide: incEntry.phoneticGuide || cur.phoneticGuide,
        exampleEn: incEntry.exampleEn || cur.exampleEn,
        exampleTk: incEntry.exampleTk || cur.exampleTk,
      };
    }
  }

  return enrichTextOfflineTranslations({
    ...existing,
    ...incoming,
    id: existing.id,
    title: incoming.title || existing.title,
    fullTranslation: incoming.fullTranslation || existing.fullTranslation,
    fullTranslationRu: incoming.fullTranslationRu || existing.fullTranslationRu,
    fullTranslationEn: incoming.fullTranslationEn || existing.fullTranslationEn,
    sentences: mergedSentences,
    glossary: mergedGlossary,
    createdAt: existing.createdAt || incoming.createdAt,
  });
}

export interface SyncImportSummary {
  addedWords: number;
  updatedWords: number;
  addedTexts: number;
  updatedTexts: number;
  addedGrammar: number;
  addedChallengeTests: number;
  addedChallengeAttempts: number;
  addedHistory: number;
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
}

export function parseAndMergeSyncJson(
  jsonString: string,
  currentWords: VocabWord[],
  currentTexts: AnalyzedText[],
  currentGrammar: GrammarQuestion[],
  currentChallengeTests: GrammarChallengeTest[] = [],
  currentChallengeAttempts: GrammarChallengeAttempt[] = []
): SyncImportSummary {
  const parsed = JSON.parse(jsonString.trim());

  let incomingWords: VocabWord[] = [];
  let incomingTexts: AnalyzedText[] = [];
  let incomingGrammar: GrammarQuestion[] = [];
  let incomingChallengeTests: GrammarChallengeTest[] = [];
  let incomingChallengeAttempts: GrammarChallengeAttempt[] = [];
  let incomingHistory: TestResultRecord[] = [];
  let importedStudyTime: StudyTimeData | undefined;
  let importedGrammarProgress: GrammarProgressData | undefined;
  let importedTopicStats: Record<string, TopicStatRecord> | undefined;
  let importedDailyTasks: DailyTasksState | undefined;
  let importedPreferences: SyncPreferences | undefined;

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        if ('turkmenTranslation' in item || 'word' in item) {
          const w = normalizeImportedWord(item);
          if (w) incomingWords.push(w);
        } else if ('rawText' in item && 'sentences' in item) {
          const t = normalizeImportedText(item);
          if (t) incomingTexts.push(t);
        } else if ('sections' in item && 'difficulty' in item && 'unitId' in item) {
          incomingChallengeTests.push(item as GrammarChallengeTest);
        }
      }
    }
  } else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.words)) {
      incomingWords = parsed.words
        .map((w: Partial<VocabWord>) => normalizeImportedWord(w))
        .filter((w: VocabWord | null): w is VocabWord => Boolean(w));
    }
    if (Array.isArray(parsed.texts)) {
      incomingTexts = parsed.texts
        .map((t: Partial<AnalyzedText>) => normalizeImportedText(t))
        .filter((t: AnalyzedText | null): t is AnalyzedText => Boolean(t));
    }
    if (Array.isArray(parsed.grammarQuestions)) {
      incomingGrammar = parsed.grammarQuestions;
    }
    if (Array.isArray(parsed.challengeTests)) {
      incomingChallengeTests = parsed.challengeTests.filter(
        (t: unknown): t is GrammarChallengeTest =>
          Boolean(t && typeof t === 'object' && 'sections' in t && 'unitId' in t)
      );
    }
    if (Array.isArray(parsed.challengeAttempts)) {
      incomingChallengeAttempts = parsed.challengeAttempts.filter(
        (a: unknown): a is GrammarChallengeAttempt =>
          Boolean(a && typeof a === 'object' && 'testId' in a && 'scorePoints' in a)
      );
    }
    const rawHistory = Array.isArray(parsed.testHistory)
      ? parsed.testHistory
      : Array.isArray(parsed.history)
      ? parsed.history
      : [];
    if (rawHistory.length > 0) {
      incomingHistory = rawHistory.filter(
        (r: unknown): r is TestResultRecord =>
          Boolean(r && typeof r === 'object' && 'id' in r && 'gameType' in r)
      );
    }
    if (parsed.studyTime && typeof parsed.studyTime.totalSeconds === 'number') {
      importedStudyTime = parsed.studyTime;
    }
    if (parsed.grammarProgress && Array.isArray(parsed.grammarProgress.completedUnits)) {
      importedGrammarProgress = parsed.grammarProgress;
    }
    if (parsed.topicStats && typeof parsed.topicStats === 'object') {
      importedTopicStats = parsed.topicStats;
    }
    if (parsed.dailyTasks && typeof parsed.dailyTasks === 'object' && parsed.dailyTasks.dateKey) {
      importedDailyTasks = parsed.dailyTasks;
    }
    if (parsed.preferences && typeof parsed.preferences === 'object') {
      importedPreferences = parsed.preferences as SyncPreferences;
    }
    if (!incomingWords.length && 'word' in parsed && 'turkmenTranslation' in parsed) {
      const w = normalizeImportedWord(parsed);
      if (w) incomingWords.push(w);
    }
    if (!incomingTexts.length && 'rawText' in parsed && 'sentences' in parsed) {
      const t = normalizeImportedText(parsed);
      if (t) incomingTexts.push(t);
    }
    if (!incomingChallengeTests.length && 'sections' in parsed && 'difficulty' in parsed && 'unitId' in parsed) {
      incomingChallengeTests.push(parsed as GrammarChallengeTest);
    }
  }

  if (
    !incomingWords.length &&
    !incomingTexts.length &&
    !incomingGrammar.length &&
    !incomingChallengeTests.length &&
    !incomingChallengeAttempts.length &&
    !incomingHistory.length &&
    !importedStudyTime &&
    !importedGrammarProgress &&
    !importedTopicStats &&
    !importedDailyTasks &&
    !importedPreferences
  ) {
    throw new Error('JSON içinde goşar ýaly söz, tekst ýa-da grammatika maglumaty tapylmady.');
  }

  // Merge words (case-insensitive deduplication by word, preserving TK/RU/EN examples)
  const wordMap = new Map<string, VocabWord>();
  for (const w of currentWords) {
    wordMap.set(w.word.toLowerCase(), w);
  }

  let addedWords = 0;
  let updatedWords = 0;
  for (const inc of incomingWords) {
    const key = inc.word.toLowerCase();
    const existing = wordMap.get(key);
    if (existing) {
      const mergedExamples = (
        inc.examples.length >= existing.examples.length ? inc.examples : existing.examples
      ).map((ex, idx) => ({
        en: inc.examples[idx]?.en || existing.examples[idx]?.en || ex.en,
        tk: inc.examples[idx]?.tk || existing.examples[idx]?.tk || ex.tk || '',
        ru: inc.examples[idx]?.ru || existing.examples[idx]?.ru || ex.ru || undefined,
      }));
      wordMap.set(key, {
        ...existing,
        level: inc.level || existing.level,
        turkmenTranslation: inc.turkmenTranslation || existing.turkmenTranslation,
        russianTranslation: inc.russianTranslation || existing.russianTranslation,
        englishDefinition: inc.englishDefinition || existing.englishDefinition,
        otherMeanings: inc.otherMeanings.length ? inc.otherMeanings : existing.otherMeanings,
        transcription: inc.transcription || existing.transcription,
        phoneticGuide: inc.phoneticGuide || existing.phoneticGuide,
        pronunciationNote: inc.pronunciationNote || existing.pronunciationNote,
        examples: mergedExamples,
        partOfSpeech: inc.partOfSpeech || existing.partOfSpeech,
        correctCount: Math.max(existing.correctCount || 0, inc.correctCount || 0),
        wrongCount: Math.max(existing.wrongCount || 0, inc.wrongCount || 0),
        updatedAt: Date.now(),
      });
      updatedWords++;
    } else {
      wordMap.set(key, inc);
      addedWords++;
    }
  }

  // Merge texts (deduplicate by rawText trimmed, combining translations & glossaries)
  const textMap = new Map<string, AnalyzedText>();
  for (const t of currentTexts) {
    textMap.set(t.rawText.trim(), t);
  }
  let addedTexts = 0;
  let updatedTexts = 0;
  for (const inc of incomingTexts) {
    const key = inc.rawText.trim();
    const existing = textMap.get(key);
    if (existing) {
      textMap.set(key, mergeTwoTexts(existing, inc));
      updatedTexts++;
    } else {
      textMap.set(key, inc);
      addedTexts++;
    }
  }

  // Merge grammar questions (preserving RU/EN fields too)
  const grammarMap = new Map<string, GrammarQuestion>();
  for (const g of currentGrammar) {
    grammarMap.set(g.promptTk.trim(), g);
  }
  let addedGrammar = 0;
  for (const g of incomingGrammar) {
    if (!g.promptTk) continue;
    const key = g.promptTk.trim();
    const existing = grammarMap.get(key);
    if (!existing) {
      grammarMap.set(key, { ...g, id: g.id || `g-${Date.now()}-${addedGrammar}` });
      addedGrammar++;
    } else {
      grammarMap.set(key, {
        ...existing,
        promptRu: g.promptRu || existing.promptRu,
        explanationRu: g.explanationRu || existing.explanationRu,
        explanationEn: g.explanationEn || existing.explanationEn,
      });
    }
  }

  // Merge challenge tests (additive, deduplicate by ID AND prompt signature)
  const challengeIdSet = new Set<string>(currentChallengeTests.map((t) => t.id));
  const challengeSigSet = new Set<string>(
    currentChallengeTests.map((t) => getChallengePromptSignature(t))
  );
  const nextChallengeTests = [...currentChallengeTests];
  let addedChallengeTests = 0;
  for (const t of incomingChallengeTests) {
    const sig = getChallengePromptSignature(t);
    if (!challengeIdSet.has(t.id) && !challengeSigSet.has(sig)) {
      challengeIdSet.add(t.id);
      challengeSigSet.add(sig);
      nextChallengeTests.push({
        ...t,
        source: t.source === 'starter' ? 'starter' : 'imported',
      });
      addedChallengeTests++;
    }
  }

  // Merge challenge attempts (deduplicate by id)
  const attemptIdSet = new Set<string>(currentChallengeAttempts.map((a) => a.id));
  const nextChallengeAttempts = [...currentChallengeAttempts];
  let addedChallengeAttempts = 0;
  for (const a of incomingChallengeAttempts) {
    if (!attemptIdSet.has(a.id)) {
      attemptIdSet.add(a.id);
      nextChallengeAttempts.push(a);
      addedChallengeAttempts++;
    }
  }
  nextChallengeAttempts.sort((a, b) => b.timestamp - a.timestamp);

  return {
    addedWords,
    updatedWords,
    addedTexts,
    updatedTexts,
    addedGrammar,
    addedChallengeTests,
    addedChallengeAttempts,
    addedHistory: incomingHistory.length,
    nextWords: Array.from(wordMap.values()).sort((a, b) => b.createdAt - a.createdAt),
    nextTexts: Array.from(textMap.values()).sort((a, b) => b.createdAt - a.createdAt),
    nextGrammar: Array.from(grammarMap.values()),
    nextChallengeTests,
    nextChallengeAttempts,
    importedHistory: incomingHistory.length > 0 ? incomingHistory : undefined,
    importedStudyTime,
    importedGrammarProgress,
    importedTopicStats,
    importedDailyTasks,
    importedPreferences,
  };
}
