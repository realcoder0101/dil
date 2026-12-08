export type AppLanguage = 'tk' | 'ru' | 'en';

export type WordStatus = 'unknown' | 'known';

export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export const CEFR_LEVELS: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface WordExample {
  en: string;
  tk: string;
  ru?: string;
}

export type WordCategory =
  | 'general'
  | 'academic'
  | 'business'
  | 'daily'
  | 'phrasal_verbs'
  | 'idioms'
  | 'collocations'
  | 'word_families';

export interface VocabWord {
  id: string;
  word: string;
  partOfSpeech: string;
  level: CEFRLevel;
  category?: WordCategory;
  turkmenTranslation: string;
  russianTranslation?: string;
  englishDefinition?: string;
  otherMeanings: string[];
  transcription: string;
  phoneticGuide: string;
  pronunciationNote?: string;
  examples: WordExample[];
  imageUrl?: string;
  status: WordStatus;
  correctCount: number;
  wrongCount: number;
  lastTestedAt?: number;
  nextReviewAt?: number;
  intervalDays?: number;
  easeFactor?: number;
  avgResponseMs?: number;
  contextUsedCount?: number;
  createdAt: number;
  updatedAt: number;
  source?: 'online' | 'imported' | 'starter';
}

export interface SentencePair {
  en: string;
  tk: string;
  ru?: string;
}

export interface ComprehensionQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanationTk: string;
  explanationRu?: string;
  explanationEn?: string;
}

export interface WordGlossaryEntry {
  word: string;
  lemma: string;
  partOfSpeech: string;
  level?: CEFRLevel;
  tk: string;
  ru?: string;
  en?: string;
  transcription: string;
  phoneticGuide: string;
  exampleEn?: string;
  exampleTk?: string;
}

export interface AnalyzedText {
  id: string;
  title: string;
  level?: CEFRLevel;
  rawText: string;
  fullTranslation: string;
  fullTranslationRu?: string;
  fullTranslationEn?: string;
  sentences: SentencePair[];
  glossary: Record<string, WordGlossaryEntry>;
  comprehensionQuestions?: ComprehensionQuestion[];
  createdAt: number;
  source?: 'online' | 'imported' | 'starter';
}

export interface ListeningItem {
  id: string;
  title: string;
  level: CEFRLevel;
  speakerMode: 'monologue' | 'dialogue';
  transcript: string;
  translationTk: string;
  translationRu?: string;
  sentences: SentencePair[];
  questions: ComprehensionQuestion[];
  createdAt: number;
  source?: 'starter' | 'online' | 'imported';
}

export interface SpeakingPrompt {
  id: string;
  level: CEFRLevel;
  category: 'phrase' | 'pronunciation' | 'toefl';
  title: string;
  textEn: string;
  ipa: string;
  translationTk: string;
  translationRu: string;
  tipTk: string;
  tipRu: string;
  tipEn: string;
}

export interface WritingPrompt {
  id: string;
  mode: 'sentence' | 'essay';
  level: CEFRLevel;
  title: string;
  promptTk: string;
  promptRu: string;
  promptEn: string;
  targetWords: string[];
  minWords: number;
  sampleAnswerEn: string;
}

export interface WritingExplanationItem {
  original?: string;
  corrected?: string;
  before?: string;
  after?: string;
  reason: string;
}

export interface WritingBetterVocabItem {
  basic?: string;
  academic?: string;
  note?: string;
  original?: string;
  upgraded?: string;
  example?: string;
  explanation?: string;
}

export interface WritingPracticeItem {
  prompt: string;
  expectedAnswer: string;
  hint: string;
  answer?: string;
  options?: string[];
}

export interface WritingSubmission {
  id: string;
  mode: 'sentence' | 'essay';
  level: CEFRLevel;
  promptTitle: string;
  userText: string;
  targetWordsUsed: string[];
  scorePct: number;
  correctedText: string;
  feedbackText: string;
  explanations?: WritingExplanationItem[];
  betterVocabulary?: WritingBetterVocabItem[];
  coherenceScore?: number;
  coherenceNote?: string;
  improvedVersion?: string;
  practiceItems?: WritingPracticeItem[];
  practiceDrills?: WritingPracticeItem[];
  createdAt: number;
}

export type CefrExamSectionSkill = 'vocab' | 'grammar' | 'reading' | 'listening';

export interface CefrExamQuestion {
  id: string;
  skill: CefrExamSectionSkill;
  passageTitle?: string;
  passageText?: string;
  audioScript?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanationTk: string;
  explanationRu?: string;
  explanationEn?: string;
}

export interface CefrExamPaper {
  id: string;
  targetLevel: CEFRLevel | 'PLACEMENT';
  title: string;
  subtitleTk: string;
  subtitleRu: string;
  subtitleEn: string;
  passPct: number;
  questions: CefrExamQuestion[];
  createdAt: number;
  source?: 'starter' | 'online' | 'imported';
}

export interface CefrExamAttempt {
  id: string;
  examId: string;
  examTitle: string;
  targetLevel: CEFRLevel | 'PLACEMENT';
  scorePct: number;
  passed: boolean;
  recommendedLevel?: CEFRLevel;
  breakdown: Record<CefrExamSectionSkill, { correct: number; total: number }>;
  timestamp: number;
}

export interface GrammarQuestion {
  id: string;
  type: 'translate_tk_to_en' | 'fill_blank';
  promptTk: string;
  promptRu?: string;
  englishTemplate?: string;
  hint?: string;
  expectedAnswers: string[];
  explanationTk: string;
  explanationRu?: string;
  explanationEn?: string;
  topic: string;
  targetWord?: string;
  level?: CEFRLevel;
  unitRef?: string;
}

export interface TestResultRecord {
  id: string;
  gameType: string;
  totalQuestions: number;
  correctCount: number;
  demotedWords: string[];
  promotedWords: string[];
  timestamp: number;
}

export interface StudyTimeData {
  totalSeconds: number;
  dailySeconds: Record<string, number>;
}

export interface LevelExamResult {
  score: number;
  total: number;
  passed: boolean;
  timestamp: number;
  weakUnits: string[];
}

export interface GrammarProgressData {
  completedUnits: string[];
  levelResults: Record<string, LevelExamResult>;
  estimatedLevel: 'A1' | 'A2' | 'B1' | 'B2';
}

export type GrammarDifficulty =
  | 'Beginner'
  | 'Elementary'
  | 'Pre-Intermediate'
  | 'Intermediate'
  | 'Upper-Intermediate'
  | 'Advanced';

export const GRAMMAR_DIFFICULTIES: GrammarDifficulty[] = [
  'Beginner',
  'Elementary',
  'Pre-Intermediate',
  'Intermediate',
  'Upper-Intermediate',
  'Advanced',
];

export interface ChallengeQuestionItem {
  id: string;
  prompt: string;
  subPromptTk?: string;
  points: number;
  expectedAnswers: string[];
  explanationTk: string;
}

export interface ChallengeSection {
  code: string;
  title: string;
  instructionsTk: string;
  totalPoints: number;
  items: ChallengeQuestionItem[];
}

export interface GrammarChallengeTest {
  id: string;
  unitId: string;
  unitRange: string;
  difficulty: GrammarDifficulty;
  testNumber: number;
  title: string;
  cefrLabel: string;
  totalPoints: number;
  introTk: string;
  rulesTk: string[];
  sections: ChallengeSection[];
  createdAt: number;
  source?: 'starter' | 'online' | 'imported';
}

export interface ChallengeItemFeedback {
  itemId: string;
  userAnswer: string;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  correctedAnswer: string;
  explanationTk: string;
}

export interface GrammarChallengeAttempt {
  id: string;
  testId: string;
  testTitle: string;
  unitId: string;
  unitRange: string;
  difficulty: GrammarDifficulty;
  scorePoints: number;
  maxPoints: number;
  percentage: number;
  toeflBand: number;
  needsRetake: boolean;
  retakeMessageTk: string;
  overallAdviceTk: string;
  weakSections: string[];
  itemFeedbacks: ChallengeItemFeedback[];
  timestamp: number;
}

export interface TopicStatRecord {
  topicKey: string;
  topicName: string;
  category:
    | 'vocab'
    | 'grammar'
    | 'dictation'
    | 'listening'
    | 'speaking'
    | 'writing'
    | 'exams';
  attempts: number;
  correctCount: number;
  totalCount: number;
  lastPct: number;
  bestPct: number;
  lastTestedAt: number;
}

export interface DailyTaskStageProgress {
  stageId: string;
  attempts: number;
  bestPct: number;
  lastPct: number;
  passed: boolean;
  completedAt?: number;
}

export interface DailyTasksState {
  dateKey: string;
  unlockedStageIndex: number;
  stageProgress: Record<string, DailyTaskStageProgress>;
  completedDaysCount: number;
}

export type MistakeSkill =
  | 'vocabulary'
  | 'grammar'
  | 'listening'
  | 'speaking'
  | 'reading'
  | 'writing'
  | 'games'
  | 'exams'
  | 'tasks';

export type MistakeCategory =
  | 'articles'
  | 'prepositions'
  | 'tenses'
  | 'word_order'
  | 'subject_verb'
  | 'vocabulary'
  | 'listening'
  | 'pronunciation'
  | 'comprehension'
  | 'grammar'
  | 'other';

export interface MistakeRecord {
  id: string;
  skill: MistakeSkill;
  topic: string;
  category?: MistakeCategory;
  itemPrompt: string;
  userAnswer: string;
  expectedAnswer: string;
  explanation?: string;
  resolved?: boolean;
  retestDueAt?: number;
  timestamp: number;
}

export type ToeflSectionSkill = 'reading' | 'listening' | 'speaking' | 'writing';

export type Toefl2026TaskType =
  | 'complete_words'
  | 'read_daily_life'
  | 'academic_passage'
  | 'choose_response'
  | 'conversation'
  | 'announcement'
  | 'academic_talk'
  | 'build_sentence'
  | 'write_email'
  | 'academic_discussion'
  | 'listen_repeat'
  | 'take_interview';

export interface ToeflTaskQuestion {
  id: string;
  section: ToeflSectionSkill;
  taskType: Toefl2026TaskType;
  title: string;
  passageText?: string;
  audioScript?: string;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  expectedText?: string;
  hint?: string;
  explanationTk: string;
  explanationRu: string;
  explanationEn: string;
}

export interface ToeflAttemptRecord {
  id: string;
  mode: 'full_simulator' | 'section_practice' | 'full_mock';
  title?: string;
  overallBand: number; // 1.0 - 6.0 (0.5 step) Estimated Score
  cefrEquivalent: CEFRLevel;
  sectionBands: Record<ToeflSectionSkill, number>;
  sectionCorrect?: Record<ToeflSectionSkill, { correct: number; total: number }>;
  durationSeconds?: number;
  durationSec?: number;
  isEstimated?: boolean;
  timestamp: number;
}

export interface ReadingSpeedRecord {
  id: string;
  textId: string;
  textTitle: string;
  level?: CEFRLevel;
  wpm: number;
  wordCount: number;
  durationSec?: number;
  comprehensionPct?: number;
  timestamp: number;
}

export interface BackupSnapshot {
  id: string;
  createdAt: number;
  timestamp?: number;
  label: string;
  wordCount: number;
  textCount: number;
  checksum: string;
  encrypted: boolean;
  sizeBytes: number;
  jsonPayload: string;
}

export interface AdaptiveState {
  lastActiveTab: TabId;
  lastLessonTitle: string;
  targetToeflBand: number;
  dailyGoalMinutes: number;
  streakDays: number;
  lastStudyDateKey: string;
  unlockedAchievements: string[];
  lastBackupExportAt?: number;
  pendingBackgroundSyncCount: number;
}

export type AiProviderMode = 'auto' | 'gemini' | 'ollama';

export interface OllamaConfig {
  enabled: boolean;
  providerMode: AiProviderMode;
  baseUrl: string;
  model: string;
}

export interface SyncPreferences {
  language?: AppLanguage;
  enGlossMode?: AppLanguage;
  enGamePromptLang?: 'tk' | 'ru';
  theme?: 'dark' | 'light';
  ollamaConfig?: OllamaConfig;
}

export interface DilciSyncBundle {
  dilciSync: number;
  bundleVersion?: number;
  checksum?: string;
  type: 'word' | 'words' | 'text' | 'texts' | 'grammar' | 'bundle' | 'pack';
  packName?: string;
  exportedAt: string;
  words?: VocabWord[];
  texts?: AnalyzedText[];
  listeningItems?: ListeningItem[];
  writingSubmissions?: WritingSubmission[];
  cefrExamPapers?: CefrExamPaper[];
  cefrExamAttempts?: CefrExamAttempt[];
  toeflAttempts?: ToeflAttemptRecord[];
  readingSpeedLogs?: ReadingSpeedRecord[];
  grammarQuestions?: GrammarQuestion[];
  challengeTests?: GrammarChallengeTest[];
  challengeAttempts?: GrammarChallengeAttempt[];
  testHistory?: TestResultRecord[];
  studyTime?: StudyTimeData;
  grammarProgress?: GrammarProgressData;
  topicStats?: Record<string, TopicStatRecord>;
  dailyTasks?: DailyTasksState;
  mistakes?: MistakeRecord[];
  adaptiveState?: AdaptiveState;
  preferences?: SyncPreferences;
}

export type TabId =
  | 'home'
  | 'vocabulary'
  | 'grammar'
  | 'listening'
  | 'speaking'
  | 'reader'
  | 'writing'
  | 'games'
  | 'exams'
  | 'tasks'
  | 'stats'
  | 'sync';
