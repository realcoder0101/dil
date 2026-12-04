export type AppLanguage = 'tk' | 'ru' | 'en';

export type WordStatus = 'unknown' | 'known';

export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export const CEFR_LEVELS: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface WordExample {
  en: string;
  tk: string;
  ru?: string;
}

export interface VocabWord {
  id: string;
  word: string;
  partOfSpeech: string;
  level: CEFRLevel;
  turkmenTranslation: string;
  russianTranslation?: string;
  englishDefinition?: string;
  otherMeanings: string[];
  transcription: string;
  phoneticGuide: string;
  pronunciationNote?: string;
  examples: WordExample[];
  status: WordStatus;
  correctCount: number;
  wrongCount: number;
  lastTestedAt?: number;
  createdAt: number;
  updatedAt: number;
  source?: 'online' | 'imported' | 'starter';
}

export interface SentencePair {
  en: string;
  tk: string;
  ru?: string;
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
  rawText: string;
  fullTranslation: string;
  fullTranslationRu?: string;
  fullTranslationEn?: string;
  sentences: SentencePair[];
  glossary: Record<string, WordGlossaryEntry>;
  createdAt: number;
  source?: 'online' | 'imported' | 'starter';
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
  category: 'vocab' | 'grammar' | 'dictation';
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

export interface SyncPreferences {
  language?: AppLanguage;
  enGlossMode?: AppLanguage;
  enGamePromptLang?: 'tk' | 'ru';
  theme?: 'dark' | 'light';
}

export interface DilciSyncBundle {
  dilciSync: number;
  type: 'word' | 'words' | 'text' | 'texts' | 'grammar' | 'bundle';
  exportedAt: string;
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
}

export type TabId =
  | 'vocabulary'
  | 'reader'
  | 'grammar'
  | 'games'
  | 'tasks'
  | 'stats'
  | 'sync';
