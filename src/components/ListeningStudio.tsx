import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Loader2,
  NotebookPen,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  ListeningItem,
  MistakeRecord,
  TopicStatRecord,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import {
  EnglishAccent,
  speakEnglish,
  speakSentencesSequentially,
  stopSpeaking,
} from '../utils/speech';

interface ListeningStudioProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  listeningItems: ListeningItem[];
  isOnline: boolean;
  canUseAi?: boolean;
  onAddListeningItem: (item: ListeningItem) => void;
  onRecordTopicResult: (
    topicKey: string,
    topicName: string,
    category: TopicStatRecord['category'],
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

type ListenStage = 'first' | 'detailed' | 'dictation' | 'shadowing' | 'compare';

const SPEEDS = [0.7, 0.85, 1.0, 1.15];

function normalizeTokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export const ListeningStudio: React.FC<ListeningStudioProps> = ({
  lang,
  meaningLang,
  listeningItems,
  isOnline,
  canUseAi,
  onAddListeningItem,
  onRecordTopicResult,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const effectiveMeaningLang = meaningLang ?? lang;
  const loc = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    () => listeningItems[0]?.id ?? ''
  );

  const [stage, setStage] = useState<ListenStage>('first');
  const [accent, setAccent] = useState<EnglishAccent>('en-US');
  const accentRef = useRef<EnglishAccent>('en-US');

  const [speed, setSpeed] = useState<number>(0.95);
  const speedRef = useRef<number>(0.95);
  const playingFlagRef = useRef<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number | null>(null);

  const [showTranscript, setShowTranscript] = useState<boolean>(false);
  const [showTranslation, setShowTranslation] = useState<boolean>(false);

  // Dictation state
  const [dictationIdx, setDictationIdx] = useState<number>(0);
  const [dictationInput, setDictationInput] = useState<string>('');
  const [dictationChecked, setDictationChecked] = useState<boolean>(false);

  // Integrated Note-Taking Pad per track
  const [notesByTrack, setNotesByTrack] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('dilci_listening_notes_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState<boolean>(false);

  // Online generator state
  const [genLevel, setGenLevel] = useState<CEFRLevel>('B1');
  const [genTopic, setGenTopic] = useState('');
  const [genMode, setGenMode] = useState<'monologue' | 'dialogue'>('monologue');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    accentRef.current = accent;
  }, [accent]);

  useEffect(() => {
    return () => {
      playingFlagRef.current = false;
      stopSpeaking();
    };
  }, []);

  const filteredItems = useMemo(() => {
    if (levelFilter === 'ALL') return listeningItems;
    return listeningItems.filter((item) => item.level === levelFilter);
  }, [listeningItems, levelFilter]);

  const activeItem = useMemo(() => {
    return (
      filteredItems.find((i) => i.id === selectedId) ||
      filteredItems[0] ||
      listeningItems[0] ||
      null
    );
  }, [filteredItems, listeningItems, selectedId]);

  const stopPlayback = () => {
    playingFlagRef.current = false;
    stopSpeaking();
    setIsPlaying(false);
    setActiveSentenceIdx(null);
  };

  const playFromSentence = (startIdx = 0) => {
    if (!activeItem || !activeItem.sentences.length) return;
    playingFlagRef.current = true;
    setIsPlaying(true);
    speakSentencesSequentially(
      activeItem.sentences.map((s) => s.en),
      {
        startIndex: Math.max(0, Math.min(activeItem.sentences.length - 1, startIdx)),
        pauseBetweenMs: stage === 'shadowing' ? 2200 : 350,
        getRate: () => speedRef.current,
        getAccent: () => accentRef.current,
        shouldContinue: () => playingFlagRef.current,
        onSentenceStart: (idx) => setActiveSentenceIdx(idx),
        onComplete: () => {
          playingFlagRef.current = false;
          setIsPlaying(false);
          setActiveSentenceIdx(null);
        },
      }
    );
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    playFromSentence(activeSentenceIdx ?? 0);
  };

  const handleStepSentence = (delta: number) => {
    if (!activeItem) return;
    const base = activeSentenceIdx ?? 0;
    const nextIdx = Math.max(0, Math.min(activeItem.sentences.length - 1, base + delta));
    playFromSentence(nextIdx);
  };

  const handleSelectTrack = (id: string) => {
    stopPlayback();
    setSelectedId(id);
    setAnswers({});
    setChecked(false);
    setDictationIdx(0);
    setDictationInput('');
    setDictationChecked(false);
  };

  const handleSwitchStage = (nextStage: ListenStage) => {
    stopPlayback();
    setStage(nextStage);
    if (nextStage === 'first') {
      setShowTranscript(false);
      setShowTranslation(false);
    } else if (nextStage === 'detailed' || nextStage === 'compare') {
      setShowTranscript(true);
      if (nextStage === 'compare') setShowTranslation(true);
    } else if (nextStage === 'dictation') {
      setShowTranscript(false);
      setDictationIdx(0);
      setDictationInput('');
      setDictationChecked(false);
    }
  };

  const handleUpdateNote = (text: string) => {
    if (!activeItem) return;
    setNotesByTrack((prev) => {
      const next = { ...prev, [activeItem.id]: text };
      try {
        localStorage.setItem('dilci_listening_notes_v1', JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  };

  const dictationSentence = activeItem?.sentences[dictationIdx]?.en || '';
  const dictationDiff = useMemo(() => {
    const expected = normalizeTokens(dictationSentence);
    const actual = normalizeTokens(dictationInput);
    const actualSet = new Set(actual);
    const tokens = expected.map((w, i) => ({
      expected: w,
      matched: actual[i] === w || actualSet.has(w),
    }));
    const matched = tokens.filter((x) => x.matched).length;
    const pct = expected.length > 0 ? Math.round((matched / expected.length) * 100) : 0;
    return { tokens, matched, total: expected.length, pct };
  }, [dictationSentence, dictationInput]);

  const handleCheckDictation = () => {
    if (!activeItem || !dictationSentence) return;
    setDictationChecked(true);
    onRecordTopicResult(
      `listening-dict-${activeItem.level}`,
      `Listening Dictation (${activeItem.level})`,
      'listening',
      dictationDiff.matched,
      Math.max(1, dictationDiff.total)
    );
    if (dictationDiff.pct < 85 && onRecordMistakes) {
      onRecordMistakes([
        {
          id: `m-ldict-${Date.now()}`,
          skill: 'listening',
          category: 'listening',
          topic: `${activeItem.title} · Dictation`,
          itemPrompt: `Listen & transcribe sentence #${dictationIdx + 1}`,
          userAnswer: dictationInput.trim() || '—',
          expectedAnswer: dictationSentence,
          explanation: `Matched ${dictationDiff.matched}/${dictationDiff.total} words.`,
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const handleCheckAnswers = () => {
    if (!activeItem) return;
    setChecked(true);
    const total = activeItem.questions.length;
    const correct = activeItem.questions.filter(
      (q) => answers[q.id] === q.correctIndex
    ).length;
    if (total > 0) {
      onRecordTopicResult(
        `listening-${activeItem.level}`,
        `Listening (${activeItem.level})`,
        'listening',
        correct,
        total
      );
      if (onRecordMistakes) {
        const now = Date.now();
        const wrongItems: MistakeRecord[] = activeItem.questions
          .filter((q) => answers[q.id] !== q.correctIndex)
          .map((q, idx) => ({
            id: `m-list-${now}-${idx}-${q.id}`,
            skill: 'listening',
            category: 'listening',
            topic: `${activeItem.title} (${activeItem.level})`,
            itemPrompt: q.question,
            userAnswer:
              answers[q.id] !== undefined
                ? q.options[answers[q.id]] || '—'
                : '—',
            expectedAnswer: q.options[q.correctIndex] || '',
            explanation:
              effectiveMeaningLang === 'ru'
                ? q.explanationRu || q.explanationTk
                : effectiveMeaningLang === 'en'
                ? q.explanationEn || q.explanationTk
                : q.explanationTk,
            timestamp: now,
          }));
        if (wrongItems.length > 0) onRecordMistakes(wrongItems);
      }
    }
  };

  const handleGenerateTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    setIsGenerating(true);
    try {
      const res = await apiPostJson('/api/listening/generate', {
        level: genLevel,
        topic: genTopic.trim() || 'academic and everyday life',
        speakerMode: genMode,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(String(data?.error || 'Error'));
      if (data.item) {
        onAddListeningItem(data.item as ListeningItem);
        handleSelectTrack(data.item.id);
        setGenTopic('');
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Error');
    } finally {
      setIsGenerating(false);
    }
  };

  const correctCount = activeItem
    ? activeItem.questions.filter((q) => answers[q.id] === q.correctIndex).length
    : 0;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.listening.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.listening.subtitle}
          </p>
        </div>

        {/* Accent Selector */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            {loc('Aksent:', 'Акцент:', 'Accent:')}
          </span>
          <select
            value={accent}
            onChange={(e) => setAccent(e.target.value as EnglishAccent)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-200"
          >
            <option value="en-US">US English</option>
            <option value="en-GB">UK English</option>
            <option value="en-AU">AU English</option>
            <option value="en-IN">IN English</option>
          </select>
        </div>
      </div>

      {/* CEFR Level Filter & Track Selector */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs font-mono">
          <button
            type="button"
            onClick={() => setLevelFilter('ALL')}
            className={`rounded-md px-2.5 py-1.5 shrink-0 cursor-pointer transition-colors ${
              levelFilter === 'ALL'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-[#131924] dark:border-slate-800 dark:text-slate-400'
            }`}
          >
            {t.vocab.allLevels} ({listeningItems.length})
          </button>
          {CEFR_LEVELS.map((lvl) => {
            const count = listeningItems.filter((item) => item.level === lvl).length;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`rounded-md px-2.5 py-1.5 shrink-0 cursor-pointer transition-colors ${
                  levelFilter === lvl
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-[#131924] dark:border-slate-800 dark:text-slate-400'
                }`}
              >
                {lvl} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {filteredItems.length === 0 ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {t.listening.emptyTracks}
            </span>
          ) : (
            filteredItems.map((item) => {
              const active = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTrack(item.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500/60 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    {item.level}
                  </span>
                  <span>{item.title}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {activeItem && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Audio Player + Smart Listening Lab Stages + Quiz */}
          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono mb-1">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {activeItem.level}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {activeItem.speakerMode === 'dialogue'
                        ? t.listening.dialogue
                        : t.listening.monologue}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {activeItem.sentences.length} {t.reader.sentencesCount}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                    {activeItem.title}
                  </h2>
                </div>

                <Headphones className="h-6 w-6 text-sky-500 shrink-0" />
              </div>

              {/* 5-Stage Smart Listening Lab Bar */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'first', label: loc('1. Ilkinji diňleýiş', '1. Первое прослушивание', '1. First Listen') },
                    { id: 'detailed', label: loc('2. Jikme-jik', '2. По частям', '2. Detailed Listen') },
                    { id: 'dictation', label: loc('3. Diktant', '3. Диктант', '3. Dictation') },
                    { id: 'shadowing', label: loc('4. Shadowing', '4. Шэдоуинг', '4. Shadowing') },
                    { id: 'compare', label: loc('5. Tekst deňeşdirme', '5. Сверка текста', '5. Transcript Compare') },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleSwitchStage(st.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      stage === st.id
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Transport & Speed Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStepSentence(-1)}
                    aria-label={t.listening.prevBtn}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 cursor-pointer"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.listening.prevBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      isPlaying
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>{t.listening.stopBtn}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>
                          {stage === 'shadowing'
                            ? loc('Shadowing Başlat (2.2s arakesme)', 'Старт Шэдоуинг', 'Play with 2.2s Shadow Pause')
                            : t.listening.playBtn}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStepSentence(1)}
                    aria-label={t.listening.nextBtn}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 cursor-pointer"
                  >
                    <span className="hidden sm:inline">{t.listening.nextBtn}</span>
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Speed Buttons */}
                <div className="flex items-center gap-1 text-xs font-mono">
                  <span className="text-slate-500 dark:text-slate-400 mr-1">
                    {t.listening.speedLabel}:
                  </span>
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`rounded-md px-2 py-1 cursor-pointer transition-colors ${
                        Math.abs(speed - sp) < 0.05
                          ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 font-semibold'
                          : 'bg-white border border-slate-200 text-slate-600 dark:bg-[#131924] dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Stage 3: Integrated Dictation Lab */}
              {stage === 'dictation' && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {loc(
                        `Sözlem #${dictationIdx + 1}/${activeItem.sentences.length} — Diňläň we eşideniňizi ýazyň`,
                        `Предложение #${dictationIdx + 1}/${activeItem.sentences.length} — Прослушайте и запишите`,
                        `Sentence #${dictationIdx + 1}/${activeItem.sentences.length} — Listen & Transcribe`
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(dictationSentence, { rate: speedRef.current, accent })
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{t.listening.playBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDictationIdx((i) => (i + 1) % activeItem.sentences.length);
                          setDictationInput('');
                          setDictationChecked(false);
                        }}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700 cursor-pointer"
                      >
                        {t.listening.nextBtn}
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={dictationInput}
                    onChange={(e) => {
                      setDictationInput(e.target.value);
                      setDictationChecked(false);
                    }}
                    placeholder={loc(
                      'Eşiden sözlemiňizi bu ýere ýazyň...',
                      'Введите услышанное предложение...',
                      'Type the sentence you heard...'
                    )}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!dictationInput.trim()}
                      onClick={handleCheckDictation}
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                    >
                      {t.grammar.checkBtn}
                    </button>
                    {dictationChecked && (
                      <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {dictationDiff.matched}/{dictationDiff.total} ({dictationDiff.pct}%)
                      </span>
                    )}
                  </div>

                  {dictationChecked && (
                    <div className="space-y-1.5 text-xs pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {dictationDiff.tokens.map((tk, i) => (
                          <span
                            key={i}
                            className={`rounded px-2 py-0.5 font-mono ${
                              tk.matched
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {tk.expected}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Transcript & Translation Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  {showTranscript ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {showTranscript
                      ? t.listening.hideTranscript
                      : t.listening.showTranscript}
                  </span>
                </button>

                {effectiveMeaningLang !== 'en' && (
                  <button
                    type="button"
                    onClick={() => setShowTranslation((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    <span>
                      {showTranslation
                        ? t.listening.hideTranslation
                        : t.listening.showTranslation}
                    </span>
                  </button>
                )}
              </div>

              {showTranscript && (
                <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/60">
                  {activeItem.sentences.map((s, idx) => {
                    const active = activeSentenceIdx === idx;
                    const translated =
                      effectiveMeaningLang === 'ru'
                        ? s.ru || s.tk
                        : s.tk;
                    return (
                      <div
                        key={idx}
                        className={`flex items-start justify-between gap-2 rounded-lg p-2.5 transition-colors ${
                          active
                            ? 'bg-sky-500/15 border border-sky-500/40'
                            : 'border border-transparent'
                        }`}
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                            {s.en}
                          </p>
                          {showTranslation && effectiveMeaningLang !== 'en' && translated && (
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {translated}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            stopPlayback();
                            setActiveSentenceIdx(idx);
                            speakEnglish(s.en, {
                              rate: speedRef.current,
                              accent: accentRef.current,
                              onEnd: () => setActiveSentenceIdx(null),
                            });
                          }}
                          aria-label={t.listening.playBtn}
                          className="shrink-0 rounded p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Integrated Note Taking + Listening Comprehension Questions */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.listening.questionsHeading}
                </h3>
                {checked && (
                  <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {t.listening.scoreLabel}: {correctCount} / {activeItem.questions.length}
                  </span>
                )}
              </div>

              {/* Quick Note-Taking Pad beside Questions (TOEFL Listening skill) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <NotebookPen className="h-3.5 w-3.5 text-sky-500" />
                  <span>
                    {loc(
                      'Diňleýän wagtyňyz bellik alyň (TOEFL Note-Taking)',
                      'Заметки при прослушивании (TOEFL Note-Taking)',
                      'Listening Scratchpad Notes'
                    )}
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={notesByTrack[activeItem.id] || ''}
                  onChange={(e) => handleUpdateNote(e.target.value)}
                  placeholder={loc(
                    'Esasy pikir, sanlar we sebäp-netije bellikleri...',
                    'Ключевые факты, имена, даты и главная мысль...',
                    'Jot main topic, names, reasons, and key facts while listening...'
                  )}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                />
              </div>

              <div className="space-y-4">
                {activeItem.questions.map((q, idx) => {
                  const picked = answers[q.id];
                  const explanation =
                    effectiveMeaningLang === 'ru'
                      ? q.explanationRu || q.explanationTk
                      : effectiveMeaningLang === 'en'
                      ? q.explanationEn || q.explanationTk
                      : q.explanationTk;

                  return (
                    <div
                      key={q.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {idx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const isPicked = picked === oIdx;
                          const isRight = q.correctIndex === oIdx;
                          let cls =
                            'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300';
                          if (checked) {
                            if (isRight) {
                              cls =
                                'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                            } else if (isPicked && !isRight) {
                              cls =
                                'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                            }
                          } else if (isPicked) {
                            cls =
                              'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold';
                          }

                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={checked}
                              onClick={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${cls}`}
                            >
                              <span>{opt}</span>
                              {checked && isRight && (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              )}
                              {checked && isPicked && !isRight && (
                                <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {checked && explanation && (
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!checked ? (
                  <button
                    type="button"
                    onClick={handleCheckAnswers}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                  >
                    {t.listening.checkAnswersBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers({});
                      setChecked(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.listening.retryBtn}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Sidebar: Online Custom Listening Track Generator */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <Sparkles className="h-4 w-4 text-sky-500" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.listening.generateTitle}
              </h3>
            </div>

            <form onSubmit={handleGenerateTrack} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={genLevel}
                  onChange={(e) => setGenLevel(e.target.value as CEFRLevel)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                >
                  {CEFR_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      CEFR {lvl}
                    </option>
                  ))}
                </select>
                <select
                  value={genMode}
                  onChange={(e) =>
                    setGenMode(e.target.value as 'monologue' | 'dialogue')
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                >
                  <option value="monologue">{t.listening.monologue}</option>
                  <option value="dialogue">{t.listening.dialogue}</option>
                </select>
              </div>

              <input
                type="text"
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                placeholder={t.listening.topicPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />

              {genError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{genError}</p>
              )}

              <button
                type="submit"
                disabled={isGenerating}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t.listening.generating}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t.listening.generateBtn}</span>
                  </>
                )}
              </button>
            </form>
          </aside>
        </div>
      )}
    </section>
  );
};
