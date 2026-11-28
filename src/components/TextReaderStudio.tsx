import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookPlus,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileUp,
  Loader2,
  Play,
  Plus,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AnalyzedText,
  CEFR_LEVELS,
  CEFRLevel,
  VocabWord,
  WordGlossaryEntry,
} from '../types';
import { extractPdfPages, getPdfPageCount } from '../utils/pdfExtractor';
import {
  speakEnglish,
  speakSentencesSequentially,
  stopSpeaking,
} from '../utils/speech';
import {
  buildSyncBundle,
  downloadJsonFile,
  extractUniqueWordTokens,
  glossaryEntriesToVocabWords,
  inferHeuristicCefrLevel,
  normalizePdfText,
  resolveGlossaryEntry,
  splitSentencesFallback,
} from '../utils/storage';

interface TextReaderStudioProps {
  texts: AnalyzedText[];
  words: VocabWord[];
  isOnline: boolean;
  onAddText: (text: AnalyzedText) => void;
  onUpdateText: (text: AnalyzedText) => void;
  onDeleteText: (id: string) => void;
  onAddWordFromReader: (word: VocabWord) => void;
  onAddWordsBatch: (newWords: VocabWord[]) => number;
}

interface TokenPart {
  raw: string;
  isWord: boolean;
  cleanKey: string;
}

function tokenizeSentence(sentence: string): TokenPart[] {
  const parts = sentence.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/g);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const isWord = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(part);
      return {
        raw: part,
        isWord,
        cleanKey: part.toLowerCase().replace(/’/g, "'"),
      };
    });
}

export const TextReaderStudio: React.FC<TextReaderStudioProps> = ({
  texts,
  words,
  isOnline,
  onAddText,
  onUpdateText,
  onDeleteText,
  onAddWordFromReader,
  onAddWordsBatch,
}) => {
  const [selectedTextId, setSelectedTextId] = useState<string>(
    () => texts[0]?.id ?? ''
  );
  const [showNewComposer, setShowNewComposer] = useState<boolean>(
    () => texts.length === 0
  );
  const [titleInput, setTitleInput] = useState('');
  const [rawInput, setRawInput] = useState('');
  const [autoAddVocab, setAutoAddVocab] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFillingGlossary, setIsFillingGlossary] = useState(false);
  const [isAddingBatch, setIsAddingBatch] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  // PDF book upload state
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [pdfStartPage, setPdfStartPage] = useState(1);
  const [pdfEndPage, setPdfEndPage] = useState(2);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [scannedPageImages, setScannedPageImages] = useState<
    Array<{ mimeType: string; data: string }>
  >([]);

  // Reading state
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number | null>(null);
  const [isReadingAll, setIsReadingAll] = useState(false);
  const readingFlagRef = useRef(false);
  const [speechRate, setSpeechRate] = useState<number>(0.95);
  const [showPerSentenceTk, setShowPerSentenceTk] = useState<boolean>(true);

  // Interactive word hover & click inspector
  const [hoveredWord, setHoveredWord] = useState<{
    key: string;
    display: string;
    entry: WordGlossaryEntry | null;
    sentenceIdx: number;
  } | null>(null);
  const [inspectedWord, setInspectedWord] = useState<{
    key: string;
    display: string;
    contextSentence: string;
    entry: WordGlossaryEntry | null;
  } | null>(null);
  const [isEnrichingWord, setIsEnrichingWord] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const autoFilledTextIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      readingFlagRef.current = false;
      stopSpeaking();
    };
  }, []);

  const activeText = useMemo(() => {
    return texts.find((t) => t.id === selectedTextId) || texts[0] || null;
  }, [texts, selectedTextId]);

  const wordLookupIndex = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of words) {
      map.set(w.word.toLowerCase().trim(), w);
    }
    return map;
  }, [words]);

  const lookupWord = (
    cleanKey: string,
    textGlossary?: Record<string, WordGlossaryEntry>
  ): WordGlossaryEntry | null => {
    return resolveGlossaryEntry(cleanKey, textGlossary, wordLookupIndex);
  };

  const missingGlossaryTokens = useMemo(() => {
    if (!activeText) return [];
    const combined = `${activeText.sentences.map((s) => s.en).join(' ')} ${activeText.rawText || ''}`;
    const tokens = extractUniqueWordTokens(combined);
    return tokens.filter(
      (tok) => !resolveGlossaryEntry(tok, activeText.glossary, wordLookupIndex)?.tk
    );
  }, [activeText, wordLookupIndex]);

  const handlePdfSelect = async (file: File) => {
    setErrorMsg(null);
    setBatchNotice(null);
    setPdfFile(file);
    setScannedPageImages([]);
    try {
      setIsExtractingPdf(true);
      const count = await getPdfPageCount(file);
      setPdfTotalPages(count);
      const initialEnd = Math.min(count, 2);
      setPdfStartPage(1);
      setPdfEndPage(initialEnd);
      if (!titleInput.trim()) {
        setTitleInput(file.name.replace(/\.pdf$/i, ''));
      }
      const res = await extractPdfPages(file, 1, initialEnd, true);
      if (res.extractedText && !res.isScannedLikely) {
        setRawInput(res.extractedText);
      } else if (res.isScannedLikely) {
        setScannedPageImages(res.pageImages);
        setRawInput(
          res.extractedText ||
            '[Skanerlenen PDF sahypasy tapyldy — «Derňe we Terjime Et» basylanda tekst awtomat okalar]'
        );
      }
    } catch {
      setErrorMsg('PDF faýlyny okap bolmady. Başga PDF ýa-da tekst goýmagy synap görüň.');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleExtractPageRange = async () => {
    if (!pdfFile) return;
    setErrorMsg(null);
    setIsExtractingPdf(true);
    setScannedPageImages([]);
    try {
      const clampedEnd = Math.min(pdfTotalPages, Math.max(pdfStartPage, pdfEndPage), pdfStartPage + 3);
      setPdfEndPage(clampedEnd);
      const res = await extractPdfPages(pdfFile, pdfStartPage, clampedEnd, true);
      if (res.extractedText && !res.isScannedLikely) {
        setRawInput(res.extractedText);
      } else if (res.isScannedLikely) {
        setScannedPageImages(res.pageImages);
        setRawInput(
          res.extractedText ||
            '[Skanerlenen PDF sahypalary taýýar — «Derňe we Terjime Et» basyň]'
        );
      }
    } catch {
      setErrorMsg('Saýlanan PDF sahypalaryny çykaryp bolmady.');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const mapServerGlossary = (entries: unknown): Record<string, WordGlossaryEntry> => {
    const glossaryMap: Record<string, WordGlossaryEntry> = {};
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (entry && typeof entry === 'object' && 'word' in entry && entry.word) {
          const e = entry as Record<string, unknown>;
          const key = String(e.word).toLowerCase().replace(/’/g, "'").trim();
          const lvl = CEFR_LEVELS.includes(e.level as CEFRLevel)
            ? (e.level as CEFRLevel)
            : inferHeuristicCefrLevel(key);
          glossaryMap[key] = {
            word: key,
            lemma: String(e.lemma || key),
            partOfSpeech: String(e.partOfSpeech || 'söz'),
            level: lvl,
            tk: String(e.tk || ''),
            transcription: String(e.transcription || ''),
            phoneticGuide: String(e.phoneticGuide || ''),
            exampleEn: String(e.exampleEn || ''),
            exampleTk: String(e.exampleTk || ''),
          };
        }
      }
    }
    return glossaryMap;
  };

  const fillMissingTokensForText = async (
    targetText: AnalyzedText,
    tokensToFill: string[]
  ): Promise<AnalyzedText> => {
    if (!isOnline || tokensToFill.length === 0) return targetText;
    setIsFillingGlossary(true);
    try {
      const res = await fetch('/api/glossary/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tokens: tokensToFill,
          context: targetText.rawText.slice(0, 1200),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(String(data?.error || 'Sözleriň terjimesi alynmady.'));
      }
      const addedGlossary = mapServerGlossary(data.entries);
      if (Object.keys(addedGlossary).length === 0) return targetText;

      const updatedText: AnalyzedText = {
        ...targetText,
        glossary: {
          ...(targetText.glossary || {}),
          ...addedGlossary,
        },
      };
      onUpdateText(updatedText);
      return updatedText;
    } catch (err) {
      console.warn('Glossary batch fill failed:', err);
      return targetText;
    } finally {
      setIsFillingGlossary(false);
    }
  };

  // Automatically enrich any saved text in the background when online if any words lack hover translations
  useEffect(() => {
    if (!activeText || !isOnline || missingGlossaryTokens.length === 0) return;
    if (autoFilledTextIdsRef.current.has(activeText.id)) return;
    autoFilledTextIdsRef.current.add(activeText.id);
    void fillMissingTokensForText(activeText, missingGlossaryTokens);
  }, [activeText?.id, isOnline, missingGlossaryTokens.length]);

  const handleAnalyzeText = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizePdfText(rawInput);
    const hasScannedOcr = scannedPageImages.length > 0 && isOnline;
    if (!cleaned && !hasScannedOcr) return;
    setErrorMsg(null);
    setBatchNotice(null);

    if (!isOnline) {
      if (scannedPageImages.length > 0 && cleaned.startsWith('[Skanerlenen PDF')) {
        setErrorMsg(
          'Bu PDF skanerlenen surat görnüşinde eken. Ony okatmak üçin online kompýuterde derňäň we JSON geçiriň.'
        );
        return;
      }
      const sentences = splitSentencesFallback(cleaned).map((en) => ({
        en,
        tk: 'Offline rejimde goşuldy (terjime üçin online kompýuterde derňäň ýa-da JSON import ediň).',
      }));
      const created: AnalyzedText = {
        id: `t-${Date.now()}`,
        title: titleInput.trim() || `Offline tekst (${new Date().toLocaleDateString()})`,
        rawText: cleaned,
        fullTranslation:
          'Bu tekst offline rejimde goşuldy. Doly türkmençe terjime üçin online kompýuterde derňäp, JSON görnüşinde şu ýere geçiriň.',
        sentences,
        glossary: {},
        createdAt: Date.now(),
        source: 'imported',
      };
      onAddText(created);
      if (autoAddVocab) {
        const { created: newVocabs } = glossaryEntriesToVocabWords(created, words);
        if (newVocabs.length > 0) {
          const addedCount = onAddWordsBatch(newVocabs);
          setBatchNotice(
            `Offline sözlükden tapylan ${addedCount} sany täze söz sözlüge goşuldy. Galan sözler üçin online kompýuterde derňäň.`
          );
        }
      }
      setSelectedTextId(created.id);
      setShowNewComposer(false);
      setRawInput('');
      setTitleInput('');
      setPdfFile(null);
      setScannedPageImages([]);
      return;
    }

    setIsAnalyzing(true);
    try {
      let data: Record<string, unknown>;
      if (scannedPageImages.length > 0) {
        const res = await fetch('/api/pdf/ocr-analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images: scannedPageImages,
            title: titleInput.trim() || undefined,
          }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(String(data.error || 'PDF sahypasy okalmady.'));
      } else {
        const res = await fetch('/api/text/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleaned,
            title: titleInput.trim() || undefined,
          }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(String(data.error || 'Tekst derňelip bilinmedi.'));
      }

      const finalRaw = String(data.rawText || cleaned);
      const glossaryMap = mapServerGlossary(data.glossaryEntries);

      const created: AnalyzedText = {
        id: `t-${Date.now()}`,
        title: String(data.title || titleInput.trim() || 'Derňelen tekst'),
        rawText: finalRaw,
        fullTranslation: String(data.fullTranslation || ''),
        sentences: Array.isArray(data.sentences)
          ? (data.sentences as Array<{ en: string; tk: string }>)
          : splitSentencesFallback(finalRaw).map((en) => ({ en, tk: '' })),
        glossary: glossaryMap,
        createdAt: Date.now(),
        source: 'online',
      };

      onAddText(created);
      if (autoAddVocab) {
        const { created: newVocabs } = glossaryEntriesToVocabWords(created, words);
        if (newVocabs.length > 0) {
          const addedCount = onAddWordsBatch(newVocabs);
          setBatchNotice(
            `Tekstdäki ${addedCount} sany täze söz awtomatik «Bilmeýän sözlerim» sanawyna goşuldy (öň bar bolan sözler gaýtalanmady).`
          );
        } else {
          setBatchNotice('Tekstdäki ähli sözler eýýäm sözlügiňizde bar eken.');
        }
      }

      setSelectedTextId(created.id);
      setShowNewComposer(false);
      setRawInput('');
      setTitleInput('');
      setPdfFile(null);
      setScannedPageImages([]);
      setInspectedWord(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Tekst derňelende säwlik boldy.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddAllWordsFromActiveText = async () => {
    if (!activeText || isAddingBatch) return;
    setIsAddingBatch(true);
    setBatchNotice(null);
    try {
      let workingText = activeText;
      if (isOnline && missingGlossaryTokens.length > 0) {
        workingText = await fillMissingTokensForText(activeText, missingGlossaryTokens);
      }

      const { created: newVocabs, untranslatedTokens } = glossaryEntriesToVocabWords(
        workingText,
        words
      );

      if (newVocabs.length === 0 && untranslatedTokens.length === 0) {
        setBatchNotice('Bu tekstdäki ähli sözler eýýäm sözlügiňizde bar.');
        return;
      }

      const addedCount = newVocabs.length > 0 ? onAddWordsBatch(newVocabs) : 0;
      if (untranslatedTokens.length > 0 && !isOnline) {
        setBatchNotice(
          `${addedCount} sany täze söz goşuldy (öň bar bolan sözler gaýtalanmady). Terjimesi ýok ${untranslatedTokens.length} söz üçin online rejimde synanyşyň.`
        );
      } else if (addedCount === 0 && untranslatedTokens.length > 0) {
        setBatchNotice(
          `Käbir sözleriň (${untranslatedTokens.length}) terjimesi alynmady — «Terjimesiz sözleri doldur» düwmesini basyp gaýtadan synanyşyň.`
        );
      } else {
        setBatchNotice(
          `${addedCount} sany täze söz sözlüge goşuldy (öň bar bolan sözler 2-nji gezek goşulmady).`
        );
      }
    } finally {
      setIsAddingBatch(false);
    }
  };

  const handleReadAll = () => {
    if (!activeText) return;
    if (isReadingAll) {
      readingFlagRef.current = false;
      stopSpeaking();
      setIsReadingAll(false);
      setActiveSentenceIdx(null);
      return;
    }

    readingFlagRef.current = true;
    setIsReadingAll(true);
    speakSentencesSequentially(
      activeText.sentences.map((s) => s.en),
      {
        rate: speechRate,
        shouldContinue: () => readingFlagRef.current,
        onSentenceStart: (idx) => setActiveSentenceIdx(idx),
        onComplete: () => {
          readingFlagRef.current = false;
          setIsReadingAll(false);
          setActiveSentenceIdx(null);
        },
      }
    );
  };

  const handleReadSingleSentence = (idx: number, en: string) => {
    readingFlagRef.current = false;
    setIsReadingAll(false);
    setActiveSentenceIdx(idx);
    speakEnglish(en, {
      rate: speechRate,
      onEnd: () => setActiveSentenceIdx(null),
      onError: () => setActiveSentenceIdx(null),
    });
  };

  const handleSelectWordInText = (
    cleanKey: string,
    display: string,
    contextSentence: string
  ) => {
    const entry = lookupWord(cleanKey, activeText?.glossary);
    setInspectedWord({
      key: cleanKey,
      display,
      contextSentence,
      entry,
    });
  };

  const handleAddInspectedToUnknown = async () => {
    if (!inspectedWord) return;
    const targetWord = inspectedWord.entry?.lemma || inspectedWord.display;
    const now = Date.now();

    if (inspectedWord.entry && inspectedWord.entry.tk) {
      const vocab: VocabWord = {
        id: `w-${targetWord.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
        word: targetWord,
        partOfSpeech: inspectedWord.entry.partOfSpeech || 'söz',
        level: inspectedWord.entry.level || inferHeuristicCefrLevel(targetWord),
        turkmenTranslation: inspectedWord.entry.tk,
        otherMeanings: [],
        transcription: inspectedWord.entry.transcription || '',
        phoneticGuide: inspectedWord.entry.phoneticGuide || '',
        examples: inspectedWord.entry.exampleEn
          ? [
              {
                en: inspectedWord.entry.exampleEn,
                tk: inspectedWord.entry.exampleTk || '',
              },
            ]
          : [
              {
                en: inspectedWord.contextSentence,
                tk:
                  activeText?.sentences.find(
                    (s) => s.en === inspectedWord.contextSentence
                  )?.tk || '',
              },
            ],
        status: 'unknown',
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
        source: activeText?.source || 'online',
      };
      onAddWordFromReader(vocab);
      return;
    }

    if (isOnline) {
      setIsEnrichingWord(true);
      try {
        const res = await fetch('/api/word/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            word: targetWord,
            contextSentence: inspectedWord.contextSentence,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          const lvl: CEFRLevel = CEFR_LEVELS.includes(data.level)
            ? data.level
            : inferHeuristicCefrLevel(data.word || targetWord);
          const vocab: VocabWord = {
            id: `w-${String(data.word || targetWord).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
            word: data.word || targetWord,
            partOfSpeech: data.partOfSpeech || 'söz',
            level: lvl,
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
          onAddWordFromReader(vocab);
          setInspectedWord({
            ...inspectedWord,
            entry: {
              word: vocab.word.toLowerCase(),
              lemma: vocab.word,
              partOfSpeech: vocab.partOfSpeech,
              level: vocab.level,
              tk: vocab.turkmenTranslation,
              transcription: vocab.transcription,
              phoneticGuide: vocab.phoneticGuide,
              exampleEn: vocab.examples[0]?.en,
              exampleTk: vocab.examples[0]?.tk,
            },
          });
        }
      } finally {
        setIsEnrichingWord(false);
      }
    }
  };

  const existingWordStatus = useMemo(() => {
    if (!inspectedWord) return null;
    const candidate = (inspectedWord.entry?.lemma || inspectedWord.key).toLowerCase();
    return words.find(
      (w) =>
        w.word.toLowerCase() === candidate ||
        w.word.toLowerCase() === inspectedWord.key.toLowerCase()
    );
  }, [inspectedWord, words]);

  const handleCopyTextJson = async () => {
    if (!activeText) return;
    const bundle = buildSyncBundle({ type: 'text', texts: [activeText] });
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      downloadJsonFile(bundle, `dilci-tekst-${activeText.id}.json`);
    }
  };

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            PDF Kitap / Tekst Okadyjy we Terjimeçi
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            PDF kitaby ýükläň ýa-da tekst goýuň: sözlem-sözlem okadýar, ähli sözleriň terjimesini we aýdylyşyny görkezýär, täze sözleri sözlüge goşýar.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewComposer((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>{showNewComposer ? 'Okadyja gaýt' : 'Täze PDF / Tekst goş'}</span>
        </button>
      </div>

      {batchNotice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          {batchNotice}
        </div>
      )}

      {/* Paste or Upload PDF Composer */}
      {showNewComposer && (
        <form
          onSubmit={handleAnalyzeText}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              PDF kitaby saýlaň ýa-da tekst goýuň
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isOnline
                ? 'Online: 100% söz terjimesi, aýdylyşy we CEFR derejesi taýýarlanar'
                : 'Offline: Sözlemlere bölüp okadar we ýerli sözlükden tapar'}
            </span>
          </div>

          {/* PDF File Drop / Upload Box */}
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-[#0B0F17]/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {pdfFile ? pdfFile.name : 'PDF kitap ýa-da faýl ýükle (.pdf)'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pdfTotalPages > 0
                      ? `Jemi ${pdfTotalPages} sahypa · Saýlanan sahypalaryň teksti çykarylar`
                      : 'Islendik sahypa aralygyny saýlap teksti awtomat çykaryp bilersiňiz'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                disabled={isExtractingPdf}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                {isExtractingPdf ? 'Okalýar...' : pdfFile ? 'Başga PDF saýla' : '.pdf saýla'}
              </button>
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handlePdfSelect(f);
                  e.target.value = '';
                }}
              />
            </div>

            {pdfFile && pdfTotalPages > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span>Sahypadan:</span>
                  <input
                    type="number"
                    min={1}
                    max={pdfTotalPages}
                    value={pdfStartPage}
                    onChange={(e) => setPdfStartPage(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#131924]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span>Sahypa çenli (iň köp 4 sahypa):</span>
                  <input
                    type="number"
                    min={pdfStartPage}
                    max={pdfTotalPages}
                    value={pdfEndPage}
                    onChange={(e) => setPdfEndPage(Math.max(pdfStartPage, Number(e.target.value) || pdfStartPage))}
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#131924]"
                  />
                </label>
                <button
                  type="button"
                  disabled={isExtractingPdf}
                  onClick={() => void handleExtractPageRange()}
                  className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
                >
                  {isExtractingPdf ? 'Çykarylýar...' : 'Saýlanan sahypalary al'}
                </button>
              </div>
            )}
          </div>

          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Tekst ady ýa-da bölümi (hökmany däl)"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
          />

          <textarea
            rows={7}
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              if (scannedPageImages.length > 0) setScannedPageImages([]);
            }}
            placeholder="PDF-den göçüren iňlisçe tekstiňizi şu ýere goýuň ýa-da ýokardan .pdf faýl saýlaň..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none leading-relaxed dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
          />

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoAddVocab}
              onChange={(e) => setAutoAddVocab(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              Tekstdäki ähli täze sözleri «Bilmeýän sözlerim» sanawyna awtomatik goş (öň bar bolsa gaýtalamaz)
            </span>
          </label>

          {errorMsg && (
            <p className="text-sm text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3">
            {texts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewComposer(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                Ýatyr
              </button>
            )}
            <button
              type="submit"
              disabled={isAnalyzing || (!rawInput.trim() && scannedPageImages.length === 0)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Derňelýär we terjime edilýär...</span>
                </>
              ) : (
                <span>
                  {isOnline ? 'Derňe we Terjime Et' : 'Offline Okat'}
                </span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Saved Texts Switcher */}
      {texts.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {texts.map((t) => {
            const active = activeText?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  stopSpeaking();
                  readingFlagRef.current = false;
                  setIsReadingAll(false);
                  setActiveSentenceIdx(null);
                  setSelectedTextId(t.id);
                  setInspectedWord(null);
                  setBatchNotice(null);
                }}
                className={`rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {t.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Active Interactive Reader + Word Inspector */}
      {activeText && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Reader Column */}
          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131924]">
              {/* Reader Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-5 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {activeText.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {activeText.sentences.length} sözlem · Islendik sözüň üstüne eltiň (terjime + aýdylyş) ýa-da basyň
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReadAll}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isReadingAll
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400'
                    }`}
                  >
                    {isReadingAll ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Duruz</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Ählisini okat</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSpeechRate((r) => (r === 0.95 ? 0.72 : 0.95))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    {speechRate === 0.95 ? '1.0× Tizlik' : '0.72× Haýal'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPerSentenceTk((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    {showPerSentenceTk ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    <span>Sözlem terjimesi</span>
                  </button>

                  {isOnline && (missingGlossaryTokens.length > 0 || isFillingGlossary) && (
                    <button
                      type="button"
                      disabled={isFillingGlossary}
                      onClick={() => void fillMissingTokensForText(activeText, missingGlossaryTokens)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-60 dark:text-sky-300 cursor-pointer"
                    >
                      {isFillingGlossary ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Sözler terjime edilýär...</span>
                        </>
                      ) : (
                        <span>Terjimesiz sözleri doldur ({missingGlossaryTokens.length})</span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isAddingBatch || isFillingGlossary}
                    onClick={() => void handleAddAllWordsFromActiveText()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-300 cursor-pointer"
                  >
                    {isAddingBatch ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Goşulýar...</span>
                      </>
                    ) : (
                      <>
                        <BookPlus className="h-3.5 w-3.5" />
                        <span>Ähli täze sözleri goş</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Sentences List with Hover/Click Words */}
              <div className="space-y-4">
                {activeText.sentences.map((sentence, sIdx) => {
                  const isActiveSentence = activeSentenceIdx === sIdx;
                  const tokens = tokenizeSentence(sentence.en);
                  return (
                    <div
                      key={sIdx}
                      className={`rounded-lg border p-4 transition-colors ${
                        isActiveSentence
                          ? 'border-sky-500/70 bg-sky-500/10'
                          : 'border-slate-200/80 bg-slate-50/50 dark:border-slate-800/90 dark:bg-[#0B0F17]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-base sm:text-[17px] leading-[1.75] text-slate-900 dark:text-slate-100">
                          {tokens.map((tok, tIdx) => {
                            if (!tok.isWord) {
                              return <span key={tIdx}>{tok.raw}</span>;
                            }
                            const entry = lookupWord(
                              tok.cleanKey,
                              activeText.glossary
                            );
                            const isSavedUnknown = words.some(
                              (w) =>
                                w.status === 'unknown' &&
                                (w.word.toLowerCase() === tok.cleanKey ||
                                  w.word.toLowerCase() ===
                                    entry?.lemma?.toLowerCase())
                            );
                            const isSelected =
                              inspectedWord?.key === tok.cleanKey;
                            const isHovered =
                              hoveredWord?.key === tok.cleanKey &&
                              hoveredWord?.sentenceIdx === sIdx;

                            return (
                              <span
                                key={tIdx}
                                className="relative inline-block"
                              >
                                <button
                                  type="button"
                                  onMouseEnter={() =>
                                    setHoveredWord({
                                      key: tok.cleanKey,
                                      display: tok.raw,
                                      entry,
                                      sentenceIdx: sIdx,
                                    })
                                  }
                                  onMouseLeave={() => setHoveredWord(null)}
                                  onClick={() =>
                                    handleSelectWordInText(
                                      tok.cleanKey,
                                      tok.raw,
                                      sentence.en
                                    )
                                  }
                                  className={`rounded px-0.5 transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-emerald-500/25 text-emerald-700 dark:text-emerald-200 underline decoration-emerald-500'
                                      : isSavedUnknown
                                      ? 'underline decoration-amber-500/80 decoration-dotted underline-offset-4 hover:bg-amber-500/15'
                                      : 'hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-300'
                                  }`}
                                >
                                  {tok.raw}
                                </button>

                                {/* Rich Hover Tooltip: Translation + Phonetic Pronunciation + IPA */}
                                {isHovered && (
                                  <span
                                    role="tooltip"
                                    className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-[#1A2232]"
                                  >
                                    <span className="block font-semibold text-emerald-700 dark:text-emerald-300">
                                      {entry?.tk || 'Terjimesi tapylmady — basyp goşuň'}
                                    </span>
                                    {(entry?.phoneticGuide || entry?.transcription) && (
                                      <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-300">
                                        {entry.phoneticGuide && (
                                          <span className="font-semibold">
                                            {entry.phoneticGuide}
                                          </span>
                                        )}
                                        {entry.transcription && (
                                          <span className="ml-1.5 font-mono text-sky-600 dark:text-sky-300">
                                            {entry.transcription}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </span>
                            );
                          })}
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            handleReadSingleSentence(sIdx, sentence.en)
                          }
                          aria-label={`${sIdx + 1}-nji sözlemi okat`}
                          className={`shrink-0 rounded-lg p-2 transition-colors cursor-pointer ${
                            isActiveSentence
                              ? 'bg-sky-500 text-white'
                              : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                          }`}
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>

                      {showPerSentenceTk && sentence.tk && (
                        <p className="mt-2 border-t border-slate-200/80 pt-2 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400 leading-relaxed">
                          {sentence.tk}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Full Turkmen Translation Below */}
              <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                  Doly türkmençe terjimesi
                </h3>
                <p className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
                  {activeText.fullTranslation}
                </p>
              </div>

              {/* Export & Delete Text Footer */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyTextJson()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
                  >
                    {copiedJson ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedJson
                        ? 'Tekst JSON göçürildi'
                        : 'Teksti JSON göçür (Offline üçin)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonFile(
                        buildSyncBundle({ type: 'text', texts: [activeText] }),
                        `dilci-tekst-${activeText.id}.json`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>.json ýükle</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteText(activeText.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Teksti öçür</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Word Inspector */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 pb-3 dark:border-slate-800">
              Saýlanan söz barada
            </h3>

            {inspectedWord ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
                      {inspectedWord.entry?.lemma || inspectedWord.display}
                    </p>
                    {inspectedWord.display.toLowerCase() !==
                      (inspectedWord.entry?.lemma || inspectedWord.display).toLowerCase() && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Tekstdäki görnüşi: {inspectedWord.display}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {inspectedWord.entry?.level && (
                        <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 mr-1.5">
                          {inspectedWord.entry.level} ·
                        </span>
                      )}
                      {inspectedWord.entry?.partOfSpeech}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      speakEnglish(
                        inspectedWord.entry?.lemma || inspectedWord.display,
                        { rate: 0.9 }
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-sky-500" />
                    <span>Diňle</span>
                  </button>
                </div>

                {inspectedWord.entry ? (
                  <div className="space-y-2.5">
                    <div>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Türkmençe terjimesi
                      </span>
                      <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                        {inspectedWord.entry.tk}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {inspectedWord.entry.transcription && (
                        <span className="font-mono text-sky-700 dark:text-sky-300">
                          {inspectedWord.entry.transcription}
                        </span>
                      )}
                      {inspectedWord.entry.phoneticGuide && (
                        <span className="text-slate-600 dark:text-slate-300">
                          Okalyşy: <strong>{inspectedWord.entry.phoneticGuide}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {isOnline
                      ? 'Bu söz tekst sözlügünde tapylmady — aşakdaky düwme bilen online derňäp bilersiňiz.'
                      : 'Bu söz offline sözlükde ýok. Online kompýuterde teksti derňäp JSON geçiriň.'}
                  </p>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Kontekst sözlemi:
                  </span>
                  <p className="mt-1 leading-relaxed">
                    {inspectedWord.contextSentence}
                  </p>
                </div>

                {existingWordStatus ? (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Bu söz eýýäm{' '}
                    <strong>
                      {existingWordStatus.status === 'known'
                        ? 'Bilýän sözleriňiziň'
                        : 'Bilmeýän sözleriňiziň'}
                    </strong>{' '}
                    sanawynda bar.
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isEnrichingWord || (!inspectedWord.entry && !isOnline)}
                    onClick={() => void handleAddInspectedToUnknown()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    {isEnrichingWord ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Derňelýär...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        <span>Bilmeýän sözlerime goş</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Çepdäki tekstden düşünmeýän sözüňize basyň.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kursory sözüň üstüne elteniňizde terjimesi we aýdylyşy peýda bolar, basanyňyzda bolsa şu ýerden bilmeýän sözleriňize goşup bilersiňiz.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
};
