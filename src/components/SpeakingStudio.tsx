import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  MessageSquare,
  Mic,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { STARTER_SPEAKING_PROMPTS } from '../data/skillsCurriculum';
import { getWordMeaning } from '../i18n/offlineGlosses';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  MistakeRecord,
  SpeakingPrompt,
  TopicStatRecord,
  VocabWord,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import { EnglishAccent, speakEnglish, stopSpeaking } from '../utils/speech';

interface SpeakingStudioProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  words: VocabWord[];
  isOnline: boolean;
  canUseAi?: boolean;
  onRecordTopicResult: (
    topicKey: string,
    topicName: string,
    category: TopicStatRecord['category'],
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface CoachEval {
  scorePct: number;
  toeflBand: number;
  dimensions: {
    grammar: number;
    vocabulary: number;
    fluency: number;
    pronunciation: number;
    completeness: number;
    coherence: number;
  };
  correctedSentence: string;
  feedbackText: string;
  pronunciationTip: string;
}

interface ChatTurn {
  id: string;
  role: 'coach' | 'user';
  text: string;
  evalData?: CoachEval;
}

const CONVO_SCENARIOS: Array<{
  id: string;
  labelTk: string;
  labelRu: string;
  labelEn: string;
  starterByLevel: Record<CEFRLevel, string>;
}> = [
  {
    id: 'daily',
    labelTk: 'Gündelik gürrüň',
    labelRu: 'Повседневная жизнь',
    labelEn: 'Daily Life',
    starterByLevel: {
      A1: 'Hello! What is your name, and what do you usually do in the morning?',
      A2: 'What do you usually do on weekends with your family or friends?',
      B1: 'Tell me about a habit or hobby that makes your everyday life better.',
      B2: 'Do you think modern technology makes people more or less social in daily life?',
      C1: 'How has remote work reshaped our daily routines and community ties?',
      C2: 'To what extent does urban design influence our spontaneous social interactions?',
    },
  },
  {
    id: 'interview',
    labelTk: 'Iş söhbetdeşligi',
    labelRu: 'Собеседование',
    labelEn: 'Job Interview',
    starterByLevel: {
      A1: 'Good morning! Can you tell me about your job or what you study?',
      A2: 'Why do you want to work in an international company?',
      B1: 'Describe a difficult decision you made at work or university.',
      B2: 'What strengths help you solve conflicts inside a team?',
      C1: 'Tell me about a time you failed to meet a deadline and how you adapted.',
      C2: 'How do you balance short-term execution against long-term strategic risks?',
    },
  },
  {
    id: 'academic',
    labelTk: 'Akademiki we TOEFL',
    labelRu: 'Академическая тема',
    labelEn: 'Academic & TOEFL',
    starterByLevel: {
      A1: 'Do you prefer studying in the morning or at night? Why?',
      A2: 'What subject is most interesting for you at school or university?',
      B1: 'Should students learn practical skills or theory first? Explain your view.',
      B2: 'Compare studying alone with studying in a small group. Which works better for you?',
      C1: 'What are the long-term implications of artificial intelligence for university education?',
      C2: 'Should public research funding prioritize immediate economic impact or foundational science?',
    },
  },
  {
    id: 'travel',
    labelTk: 'Syýahat we situasiýa',
    labelRu: 'Путешествия',
    labelEn: 'Travel & Real Situations',
    starterByLevel: {
      A1: 'Where would you like to travel, and how do you go there?',
      A2: 'Imagine you are at an airport. Ask for help finding your gate.',
      B1: 'Describe a memorable trip and one unexpected problem you solved.',
      B2: 'Does mass tourism help local economies more than it harms local culture?',
      C1: 'How should historic cities regulate short-term rentals while staying welcoming?',
      C2: 'Evaluate the trade-offs between aviation decarbonization and global mobility.',
    },
  },
];

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function buildOfflineCoachEval(spoken: string, reference: string, uiLang: AppLanguage): CoachEval {
  const spokenTokens = normalizeWords(spoken);
  const refTokens = normalizeWords(reference);
  const refSet = new Set(refTokens);
  const spokenSet = new Set(spokenTokens);

  let matched = 0;
  for (const tok of refTokens) {
    if (spokenSet.has(tok)) matched++;
  }

  const coverage = refTokens.length > 0 ? (matched / refTokens.length) * 100 : Math.min(100, spokenTokens.length * 8);
  const uniqueRatio = spokenTokens.length > 0 ? new Set(spokenTokens).size / spokenTokens.length : 0.5;
  const lenScore = Math.min(100, Math.round((spokenTokens.length / Math.max(8, refTokens.length || 16)) * 100));
  const hasPunctOrCaps = /^[A-Z]/.test(spoken.trim()) ? 8 : 0;

  const pronunciation = clampPct(refTokens.length ? coverage : Math.min(92, 65 + spokenTokens.length * 1.5));
  const completeness = clampPct(lenScore);
  const vocabulary = clampPct(55 + uniqueRatio * 40);
  const grammar = clampPct(60 + hasPunctOrCaps + (spokenTokens.length >= 6 ? 18 : 6));
  const fluency = clampPct(spokenTokens.length >= 10 ? 78 : 50 + spokenTokens.length * 2.5);
  const coherence = clampPct(spokenTokens.length >= 8 ? 76 : 58);

  const avg = Math.round((grammar + vocabulary + fluency + pronunciation + completeness + coherence) / 6);
  const toeflBand = Math.max(1.0, Math.min(6.0, Math.round((1 + (avg / 100) * 5) * 2) / 2));

  const missed = refTokens.filter((w) => !spokenSet.has(w)).slice(0, 4);
  const feedbackText =
    uiLang === 'ru'
      ? `Офлайн-оценка (6 критериев): произнесено слов — ${spokenTokens.length}. Средний результат ${avg}%. ${
          missed.length ? `Обратите внимание на слова: ${missed.join(', ')}.` : 'Темп и полнота ответа хорошие.'
        }`
      : uiLang === 'en'
      ? `Offline 6-dimension evaluation: ${spokenTokens.length} words captured (${avg}% overall). ${
          missed.length ? `Practice articulating: ${missed.join(', ')}.` : 'Good pacing and response coverage.'
        }`
      : `Offline 6-ölçegli baha: ${spokenTokens.length} söz aýdyldy (${avg}%). ${
          missed.length ? `Şu sözleri has aýdyň aýtmaga üns beriň: ${missed.join(', ')}.` : 'Tizlik we sözlem dolulygy gowy.'
        }`;

  return {
    scorePct: avg,
    toeflBand,
    dimensions: { grammar, vocabulary, fluency, pronunciation, completeness, coherence },
    correctedSentence: spoken.trim().replace(/^[a-z]/, (c) => c.toUpperCase()),
    feedbackText,
    pronunciationTip:
      missed.length > 0
        ? `Shadow slow (0.75x) focusing on: ${missed.join(', ')}`
        : 'Maintain steady pausing between clauses and emphasize stressed content words.',
  };
}

export const SpeakingStudio: React.FC<SpeakingStudioProps> = ({
  lang,
  meaningLang,
  words,
  isOnline,
  canUseAi,
  onRecordTopicResult,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const effectiveMeaningLang = meaningLang ?? lang;

  const loc = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const [practiceMode, setPracticeMode] = useState<'prompts' | 'vocab' | 'chat' | 'shadowing'>('prompts');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [accent, setAccent] = useState<EnglishAccent>('en-US');
  const [shadowRate, setShadowRate] = useState<number>(0.85);
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    () => STARTER_SPEAKING_PROMPTS[0]?.id ?? ''
  );
  const [selectedWordId, setSelectedWordId] = useState<string>(
    () => words[0]?.id ?? ''
  );

  // Recording & Speech Recognition state
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlayingBack, setIsPlayingBack] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [recDurationSec, setRecDurationSec] = useState(0);
  const recStartRef = useRef<number | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [sttSupported, setSttSupported] = useState(true);

  const [coachEval, setCoachEval] = useState<CoachEval | null>(null);
  const [isCheckingAi, setIsCheckingAi] = useState(false);

  // AI Conversation Room state
  const [chatLevel, setChatLevel] = useState<CEFRLevel>('B1');
  const [scenarioId, setScenarioId] = useState<string>('daily');
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>(() => [
    {
      id: 'init-1',
      role: 'coach',
      text: CONVO_SCENARIOS[0].starterByLevel.B1,
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    const hasStt = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
    setSttSupported(hasStt);
    return () => {
      stopSpeaking();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const filteredPrompts = useMemo(() => {
    if (levelFilter === 'ALL') return STARTER_SPEAKING_PROMPTS;
    return STARTER_SPEAKING_PROMPTS.filter((p) => p.level === levelFilter);
  }, [levelFilter]);

  const filteredVocab = useMemo(() => {
    if (levelFilter === 'ALL') return words;
    return words.filter((w) => w.level === levelFilter);
  }, [words, levelFilter]);

  const activePrompt: SpeakingPrompt | null = useMemo(() => {
    return (
      filteredPrompts.find((p) => p.id === selectedPromptId) ||
      filteredPrompts[0] ||
      STARTER_SPEAKING_PROMPTS[0] ||
      null
    );
  }, [filteredPrompts, selectedPromptId]);

  const activeWord: VocabWord | null = useMemo(() => {
    return (
      filteredVocab.find((w) => w.id === selectedWordId) ||
      filteredVocab[0] ||
      words[0] ||
      null
    );
  }, [filteredVocab, words, selectedWordId]);

  const targetText =
    practiceMode === 'vocab'
      ? activeWord?.examples[0]?.en || activeWord?.word || ''
      : activePrompt?.textEn || '';

  const wordComparison = useMemo(() => {
    const targetTokens = normalizeWords(targetText);
    const spokenSet = new Set(normalizeWords(spokenText));
    const matches = targetTokens.map((tok) => ({
      word: tok,
      matched: spokenSet.has(tok),
    }));
    const matchedCount = matches.filter((m) => m.matched).length;
    const pct =
      targetTokens.length > 0
        ? Math.round((matchedCount / targetTokens.length) * 100)
        : 0;
    const wpm =
      recDurationSec > 1 && spokenText.trim()
        ? Math.round((normalizeWords(spokenText).length / recDurationSec) * 60)
        : null;
    return { matches, matchedCount, total: targetTokens.length, pct, wpm };
  }, [targetText, spokenText, recDurationSec]);

  const resetRecordingSession = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setSpokenText('');
    setCoachEval(null);
    setMicError(null);
    setIsPlayingBack(false);
    setRecDurationSec(0);
    recStartRef.current = null;
  };

  const handleStartRecording = async (forChat = false) => {
    if (!forChat) resetRecordingSession();
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(t.speaking.noMicWarning);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mediaRecorderRef.current = recorder;
      recStartRef.current = Date.now();
      recorder.start();
      setIsRecording(true);

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (RecognitionCtor) {
        try {
          const rec = new RecognitionCtor();
          rec.lang = accent;
          rec.interimResults = true;
          rec.continuous = true;
          rec.onresult = (ev) => {
            const transcripts: string[] = [];
            for (let i = 0; i < ev.results.length; i++) {
              transcripts.push(ev.results[i][0].transcript);
            }
            const combined = transcripts.join(' ').trim();
            if (forChat) {
              setChatInput(combined);
            } else {
              setSpokenText(combined);
            }
          };
          rec.onerror = () => {};
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // ignore
        }
      }
    } catch {
      setMicError(t.speaking.noMicWarning);
    }
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    if (recStartRef.current) {
      setRecDurationSec(Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000)));
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handlePlayMyRecording = () => {
    if (!audioUrl) return;
    if (isPlayingBack && playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
      setIsPlayingBack(false);
      return;
    }
    const audio = new Audio(audioUrl);
    playbackAudioRef.current = audio;
    setIsPlayingBack(true);
    audio.onended = () => setIsPlayingBack(false);
    audio.onerror = () => setIsPlayingBack(false);
    void audio.play();
  };

  const recordSpeakingOutcome = (scorePct: number) => {
    const lvl =
      practiceMode === 'vocab'
        ? activeWord?.level || 'B1'
        : practiceMode === 'chat'
        ? chatLevel
        : activePrompt?.level || 'B1';
    onRecordTopicResult(
      `speaking-${lvl}`,
      `Speaking (${lvl})`,
      'speaking',
      scorePct,
      100
    );
    const missedWords = wordComparison.matches.filter((i) => !i.matched).map((i) => i.word);
    if ((missedWords.length > 0 || scorePct < 80) && onRecordMistakes && targetText) {
      onRecordMistakes([
        {
          id: `m-speak-${Date.now()}`,
          skill: 'speaking',
          category: 'pronunciation',
          topic: `Speaking (${lvl})`,
          itemPrompt: targetText,
          userAnswer: spokenText.trim() || '—',
          expectedAnswer: missedWords.join(', ') || targetText,
          explanation: `Missed/unclear words: ${missedWords.join(', ') || 'Check fluency & grammar'}`,
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const handleRun6DimEval = async () => {
    if (!spokenText.trim() || !targetText.trim()) return;
    setIsCheckingAi(true);
    setMicError(null);
    try {
      const res = await apiPostJson('/api/speaking/coach', {
        mode: 'evaluate',
        level: activePrompt?.level || activeWord?.level || 'B1',
        targetText,
        userReply: spokenText.trim(),
        uiLang: lang,
      });
      const data = await res.json();
      if (res.ok && data?.evaluation) {
        const ev = data.evaluation as CoachEval;
        setCoachEval(ev);
        recordSpeakingOutcome(ev.scorePct);
        return;
      }
      const off = buildOfflineCoachEval(spokenText, targetText, lang);
      setCoachEval(off);
      recordSpeakingOutcome(off.scorePct);
    } catch {
      const off = buildOfflineCoachEval(spokenText, targetText, lang);
      setCoachEval(off);
      recordSpeakingOutcome(off.scorePct);
    } finally {
      setIsCheckingAi(false);
    }
  };

  const handleResetConversation = (nextLevel: CEFRLevel, nextScenId: string) => {
    setChatLevel(nextLevel);
    setScenarioId(nextScenId);
    const scen = CONVO_SCENARIOS.find((s) => s.id === nextScenId) || CONVO_SCENARIOS[0];
    const starter = scen.starterByLevel[nextLevel];
    setChatHistory([{ id: `init-${Date.now()}`, role: 'coach', text: starter }]);
    setChatInput('');
  };

  const handleSendChatTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const reply = chatInput.trim();
    if (!reply || isChatLoading) return;

    const lastCoachPrompt =
      [...chatHistory].reverse().find((m) => m.role === 'coach')?.text || '';
    const userTurnId = `u-${Date.now()}`;
    setChatHistory((prev) => [...prev, { id: userTurnId, role: 'user', text: reply }]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      let evaluation = buildOfflineCoachEval(reply, '', lang);
      let nextCoachText = '';

      const res = await apiPostJson('/api/speaking/coach', {
        mode: 'chat',
        level: chatLevel,
        scenario: CONVO_SCENARIOS.find((s) => s.id === scenarioId)?.labelEn || 'Daily conversation',
        history: chatHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        userReply: reply,
        targetText: lastCoachPrompt,
        uiLang: lang,
      });
      const data = await res.json();
      if (res.ok) {
        if (data.evaluation) evaluation = data.evaluation as CoachEval;
        if (data.nextCoachReply) nextCoachText = String(data.nextCoachReply);
      }

      if (!nextCoachText) {
        nextCoachText =
          chatLevel === 'A1' || chatLevel === 'A2'
            ? 'Thank you for sharing! Can you give one more example or detail about your answer?'
            : 'That is an insightful perspective. What counterargument or challenge could someone raise against your point?';
      }

      setChatHistory((prev) => [
        ...prev.map((m) => (m.id === userTurnId ? { ...m, evalData: evaluation } : m)),
        { id: `c-${Date.now()}`, role: 'coach', text: nextCoachText },
      ]);

      onRecordTopicResult(`speaking-${chatLevel}`, `Speaking Coach (${chatLevel})`, 'speaking', evaluation.scorePct, 100);
      speakEnglish(nextCoachText, { rate: 0.95, accent });
    } finally {
      setIsChatLoading(false);
    }
  };

  const dimensionRows = coachEval
    ? [
        { key: 'grammar', label: loc('Grammatika', 'Грамматика', 'Grammar'), val: coachEval.dimensions.grammar },
        { key: 'vocabulary', label: loc('Söz baýlygy', 'Лексика', 'Vocabulary'), val: coachEval.dimensions.vocabulary },
        { key: 'fluency', label: loc('Erkinlik', 'Беглость', 'Fluency'), val: coachEval.dimensions.fluency },
        { key: 'pronunciation', label: loc('Aýdylyş', 'Произношение', 'Pronunciation'), val: coachEval.dimensions.pronunciation },
        { key: 'completeness', label: loc('Dolulyk', 'Полнота', 'Completeness'), val: coachEval.dimensions.completeness },
        { key: 'coherence', label: loc('Baglanyşyk', 'Связность', 'Coherence'), val: coachEval.dimensions.coherence },
      ]
    : [];

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.speaking.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.speaking.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Accent selector */}
          <select
            value={accent}
            onChange={(e) => setAccent(e.target.value as EnglishAccent)}
            aria-label="English accent"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-700 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-300"
          >
            <option value="en-US">US English</option>
            <option value="en-GB">UK English</option>
            <option value="en-AU">AU English</option>
            <option value="en-IN">IN English</option>
          </select>

          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 dark:bg-[#131924] border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'prompts', label: t.speaking.modePrompts },
                { id: 'vocab', label: t.speaking.modeVocab },
                { id: 'shadowing', label: loc('Shadowing', 'Шэдоуинг', 'Shadowing') },
                { id: 'chat', label: loc('AI Gepleşik', 'AI Диалог', 'AI Coach Chat') },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPracticeMode(m.id);
                  resetRecordingSession();
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  practiceMode === m.id
                    ? 'bg-white text-emerald-700 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* AI CONVERSATION ROOM */}
      {practiceMode === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {loc('Söhbetdeşlik sazlamalary', 'Настройки диалога', 'Conversation Setup')}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {loc(
                  'Derejäňize görä AI mugallym bilen hakyky dialoga giriň we 6 ölçeg boýunça baha alyň.',
                  'Ведите диалог с AI по вашему уровню и получайте разбор по 6 критериям.',
                  'Practice real-time dialogue tailored to your CEFR level with 6-dimension coaching.'
                )}
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                CEFR
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {CEFR_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleResetConversation(lvl, scenarioId)}
                    className={`rounded-lg border py-1.5 text-xs font-mono font-semibold cursor-pointer ${
                      chatLevel === lvl
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {loc('Tema / Ýagdaý', 'Сценарий', 'Scenario')}
              </label>
              <div className="space-y-1.5">
                {CONVO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleResetConversation(chatLevel, sc.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-medium cursor-pointer transition-colors ${
                      scenarioId === sc.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#1A2232]'
                    }`}
                  >
                    {loc(sc.labelTk, sc.labelRu, sc.labelEn)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col space-y-4 dark:border-slate-800 dark:bg-[#131924]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-500" />
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {loc('AI Gepleşik otagy', 'Комната AI-диалога', 'AI Conversation Room')} · {chatLevel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleResetConversation(chatLevel, scenarioId)}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{loc('Täzeden başla', 'Заново', 'Reset')}</span>
              </button>
            </div>

            <div className="max-h-[420px] overflow-y-auto space-y-3 pr-1">
              {chatHistory.map((turn) => (
                <div
                  key={turn.id}
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    turn.role === 'coach'
                      ? 'border-sky-500/30 bg-sky-500/5 mr-6'
                      : 'border-emerald-500/30 bg-emerald-500/5 ml-6'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      {turn.role === 'coach'
                        ? loc('AI Tälimçi', 'AI Тренер', 'AI Coach')
                        : loc('Siz', 'Вы', 'You')}
                    </span>
                    {turn.role === 'coach' && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(turn.text, { rate: 0.95, accent })}
                        className="rounded p-1 text-sky-600 hover:bg-sky-500/15 dark:text-sky-400 cursor-pointer"
                        aria-label="Listen"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                    {turn.text}
                  </p>
                  {turn.evalData && (
                    <div className="border-t border-emerald-500/20 pt-2 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center gap-3 font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                        <span>{turn.evalData.scorePct}%</span>
                        <span>·</span>
                        <span>TOEFL Est. {turn.evalData.toeflBand.toFixed(1)}/6.0</span>
                        <span>·</span>
                        <span>Grammar {turn.evalData.dimensions.grammar}%</span>
                        <span>·</span>
                        <span>Fluency {turn.evalData.dimensions.fluency}%</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        {turn.evalData.feedbackText}
                      </p>
                      {turn.evalData.correctedSentence && (
                        <p className="text-slate-600 dark:text-slate-400">
                          <strong>{loc('Dogry wariant:', 'Лучше так:', 'Better phrasing:')}</strong>{' '}
                          {turn.evalData.correctedSentence}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {isChatLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{t.speaking.analyzingFeedback}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleSendChatTurn} className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>{loc('Ses bilen jogap ber', 'Ответить голосом', 'Speak Reply')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{t.speaking.stopRecBtn}</span>
                  </button>
                )}
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={loc(
                    'Iňlisçe jogabyňyzy ýazyň ýa-da mikrofon bilen aýdyň...',
                    'Напишите ответ на английском или продиктуйте...',
                    'Type or speak your English response...'
                  )}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || isChatLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{loc('Iber', 'Отправить', 'Send')}</span>
                </button>
              </div>
              {micError && <p className="text-xs text-rose-600 dark:text-rose-400">{micError}</p>}
            </form>
          </div>
        </div>
      ) : (
        <>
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
            {/* Left List */}
            <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
              <div className="max-h-[340px] lg:max-h-[540px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
                {practiceMode !== 'vocab'
                  ? filteredPrompts.map((p) => {
                      const selected = activePrompt?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPromptId(p.id);
                            resetRecordingSession();
                          }}
                          className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-emerald-500/10'
                              : 'hover:bg-slate-50 dark:hover:bg-[#1A2232]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-sky-600 dark:text-sky-400">
                            <span>{p.level}</span>
                            <span className="uppercase">{p.category}</span>
                          </div>
                          <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {p.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                            {p.textEn}
                          </p>
                        </button>
                      );
                    })
                  : filteredVocab.map((w) => {
                      const selected = activeWord?.id === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setSelectedWordId(w.id);
                            resetRecordingSession();
                          }}
                          className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-emerald-500/10'
                              : 'hover:bg-slate-50 dark:hover:bg-[#1A2232]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {w.word}
                            </span>
                            <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                              {w.level}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                            {getWordMeaning(w, effectiveMeaningLang)}
                          </p>
                        </button>
                      );
                    })}
              </div>
            </div>

            {/* Right Practice Studio */}
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
              {/* Shadowing Instructions Banner */}
              {practiceMode === 'shadowing' && (
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-sky-800 dark:text-sky-200">
                      {loc(
                        'Shadowing tertibi: Diňläň → Şol tizlikde gaýtalaň → Deňeşdiriň',
                        'Режим шэдоуинга: Слушайте → Повторяйте в темпе → Сравнивайте',
                        'Shadowing Loop: Listen → Repeat in sync → Compare rhythm & matched words'
                      )}
                    </span>
                    <div className="flex items-center gap-1 font-mono text-xs">
                      {[0.7, 0.85, 1.0, 1.15].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setShadowRate(r)}
                          className={`rounded px-2 py-0.5 cursor-pointer ${
                            Math.abs(shadowRate - r) < 0.03
                              ? 'bg-sky-600 text-white font-bold'
                              : 'bg-white text-slate-600 dark:bg-[#131924] dark:text-slate-300'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Target Sentence Card */}
              <div className="space-y-3 border-b border-slate-200 pb-5 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                    {practiceMode === 'vocab'
                      ? `${activeWord?.level} · ${activeWord?.word}`
                      : `${activePrompt?.level} · ${activePrompt?.title}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(targetText, {
                          rate: practiceMode === 'shadowing' ? shadowRate : 0.95,
                          accent,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-sky-500" />
                      <span>
                        {practiceMode === 'shadowing'
                          ? `${t.speaking.listenRefBtn} (${shadowRate}x)`
                          : t.speaking.listenRefBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => speakEnglish(targetText, { rate: 0.68, accent })}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                    >
                      {t.speaking.slowRefBtn}
                    </button>
                  </div>
                </div>

                <p className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 leading-relaxed">
                  {targetText}
                </p>

                {(practiceMode !== 'vocab' ? activePrompt?.ipa : activeWord?.transcription) && (
                  <p className="font-mono text-xs text-sky-700 dark:text-sky-300">
                    {practiceMode !== 'vocab' ? activePrompt?.ipa : activeWord?.transcription}
                  </p>
                )}

                {effectiveMeaningLang !== 'en' && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {practiceMode !== 'vocab'
                      ? effectiveMeaningLang === 'ru'
                        ? activePrompt?.translationRu
                        : activePrompt?.translationTk
                      : activeWord
                      ? getWordMeaning(activeWord, effectiveMeaningLang)
                      : ''}
                  </p>
                )}

                {practiceMode !== 'vocab' && activePrompt && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                    <strong className="font-semibold">{t.speaking.pronunciationTipLabel}: </strong>
                    {effectiveMeaningLang === 'ru'
                      ? activePrompt.tipRu
                      : effectiveMeaningLang === 'en'
                      ? activePrompt.tipEn
                      : activePrompt.tipTk}
                  </div>
                )}
              </div>

              {/* Microphone & Recording Controls */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={() => void handleStartRecording(false)}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                    >
                      <Mic className="h-4 w-4" />
                      <span>{t.speaking.startRecBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>{t.speaking.stopRecBtn}</span>
                    </button>
                  )}

                  {audioUrl && (
                    <button
                      type="button"
                      onClick={handlePlayMyRecording}
                      className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                    >
                      {isPlayingBack ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          <span>{t.speaking.stopMyVoiceBtn}</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>{t.speaking.playMyVoiceBtn}</span>
                        </>
                      )}
                    </button>
                  )}

                  {(audioUrl || spokenText) && (
                    <button
                      type="button"
                      onClick={resetRecordingSession}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t.speaking.clearRecordingBtn}</span>
                    </button>
                  )}
                </div>

                {isRecording && (
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    {t.speaking.recordingActive}
                  </p>
                )}
                {micError && <p className="text-xs text-rose-600 dark:text-rose-400">{micError}</p>}
                {!sttSupported && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.speaking.noSttNote}
                  </p>
                )}

                {/* Recognized / Typed Speech Transcript + Word Match */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B0F17]/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {t.speaking.recognizedLabel}
                    </label>
                    {spokenText.trim() && (
                      <div className="flex items-center gap-3 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        <span>
                          {t.speaking.accuracyLabel}: {wordComparison.pct}%
                        </span>
                        {wordComparison.wpm !== null && (
                          <span className="text-sky-600 dark:text-sky-400">
                            {wordComparison.wpm} WPM
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={spokenText}
                    onChange={(e) => setSpokenText(e.target.value)}
                    placeholder={t.speaking.manualSpokenPlaceholder}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                  />

                  {spokenText.trim() && (
                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {t.speaking.wordMatchHeading}:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {wordComparison.matches.map((m, idx) => (
                          <span
                            key={idx}
                            className={`rounded-md px-2 py-0.5 text-xs font-mono ${
                              m.matched
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {m.word}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {spokenText.trim() && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isCheckingAi}
                        onClick={() => void handleRun6DimEval()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
                      >
                        {isCheckingAi ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isCheckingAi
                            ? t.speaking.analyzingFeedback
                            : loc(
                                '6-ölçegli doly seljerme al',
                                'Разбор по 6 критериям',
                                'Run 6-Dimension Coach Eval'
                              )}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 6-Dimension Coach Evaluation Output */}
                {coachEval && (
                  <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-500/20 pb-2.5">
                      <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {loc(
                          'Gepleşik 6-ölçegli seljermesi',
                          'Детальная оценка речи',
                          '6-Dimension Speaking Evaluation'
                        )}
                      </span>
                      <div className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                        {coachEval.scorePct}% · TOEFL Est. {coachEval.toeflBand.toFixed(1)} / 6.0
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {dimensionRows.map((d) => (
                        <div
                          key={d.key}
                          className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-[#131924]"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-600 dark:text-slate-300">{d.label}</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {d.val}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className={d.val >= 75 ? 'h-full bg-emerald-500' : 'h-full bg-amber-500'}
                              style={{ width: `${d.val}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                      {coachEval.feedbackText}
                    </p>
                    {coachEval.correctedSentence && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <strong>{loc('Nusga düzediş:', 'Улучшенный вариант:', 'Model phrasing:')}</strong>{' '}
                        {coachEval.correctedSentence}
                      </p>
                    )}
                    {coachEval.pronunciationTip && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>{t.speaking.pronunciationTipLabel}: </strong>
                        {coachEval.pronunciationTip}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
