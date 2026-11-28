import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  CEFR_LEVELS,
  CEFRLevel,
  VocabWord,
  WordExample,
  WordStatus,
} from '../types';
import { speakEnglish } from '../utils/speech';
import {
  buildSyncBundle,
  downloadJsonFile,
  inferHeuristicCefrLevel,
} from '../utils/storage';

interface VocabularyStudioProps {
  words: VocabWord[];
  isOnline: boolean;
  onAddWord: (word: VocabWord) => void;
  onUpdateWord: (word: VocabWord) => void;
  onToggleStatus: (id: string, nextStatus: WordStatus) => void;
  onDeleteWord: (id: string) => void;
  onOpenSync: () => void;
}

export const VocabularyStudio: React.FC<VocabularyStudioProps> = ({
  words,
  isOnline,
  onAddWord,
  onUpdateWord,
  onToggleStatus,
  onDeleteWord,
  onOpenSync,
}) => {
  const [newWordInput, setNewWordInput] = useState('');
  const [contextInput, setContextInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual offline entry fallback
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTranslation, setManualTranslation] = useState('');
  const [manualTranscription, setManualTranscription] = useState('');
  const [manualLevel, setManualLevel] = useState<CEFRLevel>('B1');
  const [manualExampleEn, setManualExampleEn] = useState('');
  const [manualExampleTk, setManualExampleTk] = useState('');

  // List filter & selection
  const [filter, setFilter] = useState<'all' | 'unknown' | 'known'>('unknown');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => words[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  // In-place word edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editWord, setEditWord] = useState('');
  const [editPartOfSpeech, setEditPartOfSpeech] = useState('');
  const [editLevel, setEditLevel] = useState<CEFRLevel>('B1');
  const [editTranslation, setEditTranslation] = useState('');
  const [editOtherMeanings, setEditOtherMeanings] = useState('');
  const [editTranscription, setEditTranscription] = useState('');
  const [editPhoneticGuide, setEditPhoneticGuide] = useState('');
  const [editPronunciationNote, setEditPronunciationNote] = useState('');
  const [editExamples, setEditExamples] = useState<WordExample[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return words.filter((w) => {
      if (filter !== 'all' && w.status !== filter) return false;
      if (levelFilter !== 'ALL' && w.level !== levelFilter) return false;
      if (!q) return true;
      return (
        w.word.toLowerCase().includes(q) ||
        w.turkmenTranslation.toLowerCase().includes(q)
      );
    });
  }, [words, filter, levelFilter, searchQuery]);

  const activeWord = useMemo(() => {
    return (
      filteredWords.find((w) => w.id === selectedId) ||
      words.find((w) => w.id === selectedId) ||
      filteredWords[0] ||
      words[0] ||
      null
    );
  }, [filteredWords, words, selectedId]);

  const unknownCount = words.filter((w) => w.status === 'unknown').length;
  const knownCount = words.filter((w) => w.status === 'known').length;

  const handleAnalyzeAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWordInput.trim();
    if (!trimmed) return;
    setErrorMsg(null);

    if (showManualForm) {
      if (!manualTranslation.trim()) {
        setErrorMsg('Türkmençe terjimesini giriziň.');
        return;
      }
      const now = Date.now();
      const created: VocabWord = {
        id: `w-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
        word: trimmed,
        partOfSpeech: 'söz',
        level: manualLevel,
        turkmenTranslation: manualTranslation.trim(),
        otherMeanings: [],
        transcription: manualTranscription.trim() || `/${trimmed.toLowerCase()}/`,
        phoneticGuide: trimmed,
        examples: manualExampleEn.trim()
          ? [{ en: manualExampleEn.trim(), tk: manualExampleTk.trim() || manualTranslation.trim() }]
          : [],
        status: 'unknown',
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
        source: 'imported',
      };
      onAddWord(created);
      setSelectedId(created.id);
      setNewWordInput('');
      setManualTranslation('');
      setManualTranscription('');
      setManualExampleEn('');
      setManualExampleTk('');
      setShowManualForm(false);
      return;
    }

    if (!isOnline) {
      setErrorMsg(
        'Offline rejimdesiz. Online kompýuterden JSON göçürip "JSON Sinhron" bölümine goýuň ýa-da aşakda el bilen goşuň.'
      );
      setShowManualForm(true);
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/word/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: trimmed,
          contextSentence: contextInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Söz derňelip bilinmedi.');
      }

      const now = Date.now();
      const detectedLevel: CEFRLevel = CEFR_LEVELS.includes(data.level)
        ? data.level
        : inferHeuristicCefrLevel(data.word || trimmed);

      const created: VocabWord = {
        id: `w-${String(data.word || trimmed).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
        word: data.word || trimmed,
        partOfSpeech: data.partOfSpeech || 'söz',
        level: detectedLevel,
        turkmenTranslation: data.turkmenTranslation || '',
        otherMeanings: Array.isArray(data.otherMeanings) ? data.otherMeanings : [],
        transcription: data.transcription || '',
        phoneticGuide: data.phoneticGuide || '',
        pronunciationNote: data.pronunciationNote || '',
        examples: Array.isArray(data.examples) ? data.examples : [],
        status: 'unknown',
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
        source: 'online',
      };

      onAddWord(created);
      setSelectedId(created.id);
      setFilter('unknown');
      setNewWordInput('');
      setContextInput('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Online baglanyşyk başartmady. Offline bolsaňyz el bilen goşup ýa-da JSON kabul edip bilersiňiz.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePlay = (text: string, rate = 0.95) => {
    setSpeakingText(text);
    speakEnglish(text, {
      rate,
      onEnd: () => setSpeakingText(null),
      onError: () => setSpeakingText(null),
    });
  };

  const handleCopyWordJson = async (word: VocabWord) => {
    const bundle = buildSyncBundle({ type: 'word', words: [word] });
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedId(word.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      downloadJsonFile(bundle, `dilci-${word.word.toLowerCase()}.json`);
    }
  };

  const startEditing = (wordObj: VocabWord) => {
    setEditWord(wordObj.word);
    setEditPartOfSpeech(wordObj.partOfSpeech);
    setEditLevel(wordObj.level);
    setEditTranslation(wordObj.turkmenTranslation);
    setEditOtherMeanings(wordObj.otherMeanings.join(', '));
    setEditTranscription(wordObj.transcription);
    setEditPhoneticGuide(wordObj.phoneticGuide);
    setEditPronunciationNote(wordObj.pronunciationNote ?? '');
    setEditExamples(wordObj.examples.map((e) => ({ ...e })));
    setEditError(null);
    setIsEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWord) return;
    if (!editWord.trim() || !editTranslation.trim()) {
      setEditError('Iňlis sözi we türkmençe terjimesi boş bolmaly däl.');
      return;
    }

    const cleanedOther = editOtherMeanings
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const cleanedExamples = editExamples
      .map((ex) => ({ en: ex.en.trim(), tk: ex.tk.trim() }))
      .filter((ex) => ex.en.length > 0);

    onUpdateWord({
      ...activeWord,
      word: editWord.trim(),
      partOfSpeech: editPartOfSpeech.trim() || 'söz',
      level: editLevel,
      turkmenTranslation: editTranslation.trim(),
      otherMeanings: cleanedOther,
      transcription: editTranscription.trim(),
      phoneticGuide: editPhoneticGuide.trim(),
      pronunciationNote: editPronunciationNote.trim() || undefined,
      examples: cleanedExamples,
      updatedAt: Date.now(),
    });
    setIsEditing(false);
    setEditError(null);
  };

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Add Word Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Bilmeýän sözlerim we Sözlük
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Düşünmeýän iňlis sözüňizi ýazyň: takyk türkmençe terjimesi, A1–C2 derejesi, transkripsiýasy, aýdylyşy we mysal sözlemleri taýýar bolar.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              {showManualForm ? 'Online awtomatik derňewe geç' : 'El bilen goş (Offline)'}
            </button>
            <button
              type="button"
              onClick={onOpenSync}
              className="font-medium text-emerald-600 hover:text-emerald-700 underline underline-offset-4 dark:text-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
            >
              JSON kabul et / geçir
            </button>
          </div>
        </div>

        <form onSubmit={handleAnalyzeAndAdd} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="word-input" className="sr-only">
                Iňlis sözi
              </label>
              <input
                id="word-input"
                type="text"
                value={newWordInput}
                onChange={(e) => setNewWordInput(e.target.value)}
                placeholder="Mysal: resilient, ubiquitous, breakthrough..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {!showManualForm && (
              <div className="md:col-span-5">
                <label htmlFor="context-input" className="sr-only">
                  Kontekst sözlemi (hökmany däl)
                </label>
                <input
                  id="context-input"
                  type="text"
                  value={contextInput}
                  onChange={(e) => setContextInput(e.target.value)}
                  placeholder="Kontekst sözlemi (hökmany däl, has takyk terjime üçin)"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            )}

            <div className={showManualForm ? 'md:col-span-7 flex justify-end' : 'md:col-span-2'}>
              <button
                type="submit"
                disabled={isAnalyzing || !newWordInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Derňelýär...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>{showManualForm ? 'Ýatda sakla' : 'Goş we Terjime Et'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {showManualForm && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={manualTranslation}
                onChange={(e) => setManualTranslation(e.target.value)}
                placeholder="Türkmençe terjimesi (hökmany)"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <input
                type="text"
                value={manualTranscription}
                onChange={(e) => setManualTranscription(e.target.value)}
                placeholder="Transkripsiýasy, mysal: /rɪˈzɪliənt/"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <select
                value={manualLevel}
                onChange={(e) => setManualLevel(e.target.value as CEFRLevel)}
                aria-label="CEFR derejesi"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              >
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Dereje: {lvl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={manualExampleEn}
                onChange={(e) => setManualExampleEn(e.target.value)}
                placeholder="Mysal sözlem (Iňlisçe)"
                className="md:col-span-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <input
                type="text"
                value={manualExampleTk}
                onChange={(e) => setManualExampleTk(e.target.value)}
                placeholder="Mysal sözlem terjimesi (Türkmençe)"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-sm text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}
        </form>
      </div>

      {/* Main Split Workspace: Left Word List + Right Rich Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="border-b border-slate-200 p-4 space-y-3 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Söz ýa-da türkmençe many gözle..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </div>

            {/* Segmented Filter Control */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
              <button
                type="button"
                onClick={() => setFilter('unknown')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'unknown'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Bilmeýän ({unknownCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('known')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'known'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Bilýän ({knownCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Hemmesi ({words.length})
              </button>
            </div>

            {/* CEFR Level Filter Strip */}
            <div className="flex items-center gap-1 overflow-x-auto text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setLevelFilter('ALL')}
                className={`rounded-md px-2 py-1 cursor-pointer transition-colors ${
                  levelFilter === 'ALL'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232]'
                }`}
              >
                Ählisi
              </button>
              {CEFR_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-md px-2 py-1 cursor-pointer transition-colors ${
                    levelFilter === lvl
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800/80">
            {filteredWords.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Bu sanawda heniz söz ýok.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Ýokardan täze iňlis sözüni goşuň ýa-da JSON arkaly geçiriň.
                </p>
              </div>
            ) : (
              filteredWords.map((item) => {
                const selected = activeWord?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setIsEditing(false);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      selected
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1A2232]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {item.word}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.transcription}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-1">
                        {item.turkmenTranslation}
                      </p>
                    </div>
                    <span className="text-xs font-mono whitespace-nowrap shrink-0 pt-0.5 text-slate-500 dark:text-slate-400">
                      {item.level}
                      <span className="mx-1.5">·</span>
                      <span
                        className={`font-sans font-medium ${
                          item.status === 'known'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.status === 'known' ? 'Bilýän' : 'Bilmeýän'}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Card */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131924]">
          {activeWord && isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                  Sözi üýtgetmek: {activeWord.word}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                  <span>Ýatyr</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Iňlis sözi
                  </label>
                  <input
                    type="text"
                    value={editWord}
                    onChange={(e) => setEditWord(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Söz topary
                  </label>
                  <input
                    type="text"
                    value={editPartOfSpeech}
                    onChange={(e) => setEditPartOfSpeech(e.target.value)}
                    placeholder="mysal: sypat (adjective)"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    CEFR Derejesi
                  </label>
                  <select
                    value={editLevel}
                    onChange={(e) => setEditLevel(e.target.value as CEFRLevel)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Türkmençe esasy terjimesi
                </label>
                <input
                  type="text"
                  value={editTranslation}
                  onChange={(e) => setEditTranslation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Goşmaça manylary (otur bilen bölüň)
                </label>
                <input
                  type="text"
                  value={editOtherMeanings}
                  onChange={(e) => setEditOtherMeanings(e.target.value)}
                  placeholder="mysal: durnukly, gaýduwsyz"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    IPA transkripsiýasy
                  </label>
                  <input
                    type="text"
                    value={editTranscription}
                    onChange={(e) => setEditTranscription(e.target.value)}
                    placeholder="/rɪˈzɪliənt/"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Türkmençe okalyşy
                  </label>
                  <input
                    type="text"
                    value={editPhoneticGuide}
                    onChange={(e) => setEditPhoneticGuide(e.target.value)}
                    placeholder="ri-ZIL-ýent"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Aýdylyş belligi (hökmany däl)
                </label>
                <input
                  type="text"
                  value={editPronunciationNote}
                  onChange={(e) => setEditPronunciationNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Mysal sözlemler
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditExamples((prev) => [...prev, { en: '', tk: '' }])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Mysal sözlem goş</span>
                  </button>
                </div>

                {editExamples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        Mysal {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditExamples((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-xs text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
                      >
                        Aýyr
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ex.en}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditExamples((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, en: val } : item
                          )
                        );
                      }}
                      placeholder="Iňlisçe sözlem"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={ex.tk}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditExamples((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, tk: val } : item
                          )
                        );
                      }}
                      placeholder="Türkmençe terjimesi"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                    />
                  </div>
                ))}
              </div>

              {editError && (
                <p className="text-sm text-rose-600 dark:text-rose-400">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  Ýatyr
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                >
                  Üýtgeşmeleri ýatda sakla
                </button>
              </div>
            </form>
          ) : activeWord ? (
            <div className="space-y-6">
              {/* Header row */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    <span className="font-mono font-semibold text-sky-700 dark:text-sky-300">
                      Dereje {activeWord.level}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeWord.partOfSpeech}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        activeWord.status === 'known'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-amber-600 dark:text-amber-400 font-semibold'
                      }
                    >
                      {activeWord.status === 'known' ? 'Bilýän sözüm' : 'Bilmeýän sözüm'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono">
                      Dogry {activeWord.correctCount} / Ýalňyş {activeWord.wrongCount}
                    </span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {activeWord.word}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="font-mono text-sky-700 dark:text-sky-300">
                      {activeWord.transcription}
                    </span>
                    {activeWord.phoneticGuide && (
                      <span className="text-slate-600 dark:text-slate-300">
                        Okalyşy: <strong className="font-semibold text-slate-900 dark:text-slate-100">{activeWord.phoneticGuide}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Audio Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlay(activeWord.word, 0.95)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      speakingText === activeWord.word
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]'
                    }`}
                  >
                    <Volume2 className="h-4 w-4 text-sky-500" />
                    <span>Diňle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlay(activeWord.word, 0.65)}
                    title="Haýal aýdylyşy diňle"
                    className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
                  >
                    0.65× Haýal
                  </button>
                </div>
              </div>

              {/* Turkmen Translation */}
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                  Türkmençe terjimesi
                </h3>
                <p className="mt-1.5 text-xl font-semibold text-emerald-700 dark:text-emerald-300 leading-snug">
                  {activeWord.turkmenTranslation}
                </p>
                {activeWord.otherMeanings.length > 0 && (
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Goşmaça manylary: {activeWord.otherMeanings.join(' · ')}
                  </p>
                )}
                {activeWord.pronunciationNote && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    Aýdylyş belligi: {activeWord.pronunciationNote}
                  </p>
                )}
              </div>

              {/* Example Sentences */}
              <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                  Sözlemlerde ulanylyşy
                </h3>
                {activeWord.examples.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Mysal sözlemler goşulmadyk.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {activeWord.examples.map((ex, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-3 rounded-lg border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                      >
                        <div className="space-y-1">
                          <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                            {ex.en}
                          </p>
                          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            {ex.tk}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePlay(ex.en, 0.92)}
                          aria-label="Sözlemi diňle"
                          className="shrink-0 rounded-md p-2 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onToggleStatus(
                        activeWord.id,
                        activeWord.status === 'unknown' ? 'known' : 'unknown'
                      )
                    }
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeWord.status === 'unknown'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400'
                        : 'border border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {activeWord.status === 'unknown'
                        ? 'Öwrendim (Bilýänlere geçir)'
                        : 'Bilmeýänlere gaýtar'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditing(activeWord)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] whitespace-nowrap"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Üýtget</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyWordJson(activeWord)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] whitespace-nowrap"
                  >
                    {copiedId === activeWord.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedId === activeWord.id ? 'JSON göçürildi' : 'JSON göçür'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonFile(
                        buildSyncBundle({ type: 'word', words: [activeWord] }),
                        `dilci-${activeWord.word.toLowerCase()}.json`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>.json ýükle</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteWord(activeWord.id)}
                  aria-label="Sözi öçür"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Öçür</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Jikme-jik görmek üçin çep tarapdan bir söz saýlaň ýa-da ýokardan täze söz goşuň.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
