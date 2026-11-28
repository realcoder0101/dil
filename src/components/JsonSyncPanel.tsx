import React, { useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileJson,
  Upload,
} from 'lucide-react';
import {
  AnalyzedText,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarProgressData,
  GrammarQuestion,
  StudyTimeData,
  VocabWord,
} from '../types';
import {
  buildSyncBundle,
  downloadJsonFile,
  parseAndMergeSyncJson,
} from '../utils/storage';

interface JsonSyncPanelProps {
  words: VocabWord[];
  texts: AnalyzedText[];
  grammarQuestions: GrammarQuestion[];
  challengeTests: GrammarChallengeTest[];
  challengeAttempts: GrammarChallengeAttempt[];
  studyTime: StudyTimeData;
  grammarProgress: GrammarProgressData;
  onImportComplete: (payload: {
    nextWords: VocabWord[];
    nextTexts: AnalyzedText[];
    nextGrammar: GrammarQuestion[];
    nextChallengeTests: GrammarChallengeTest[];
    nextChallengeAttempts: GrammarChallengeAttempt[];
    importedStudyTime?: StudyTimeData;
    importedGrammarProgress?: GrammarProgressData;
  }) => void;
}

export const JsonSyncPanel: React.FC<JsonSyncPanelProps> = ({
  words,
  texts,
  grammarQuestions,
  challengeTests,
  challengeAttempts,
  studyTime,
  grammarProgress,
  onImportComplete,
}) => {
  const [pasteInput, setPasteInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportText = (rawJson: string) => {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      setStatusMessage({
        type: 'error',
        text: 'Ilki bilen JSON tekstini goýuň ýa-da .json faýl saýlaň.',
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
        importedStudyTime: summary.importedStudyTime,
        importedGrammarProgress: summary.importedGrammarProgress,
      });
      setPasteInput('');
      const parts: string[] = [];
      if (summary.addedWords > 0) parts.push(`${summary.addedWords} täze söz`);
      if (summary.updatedWords > 0) parts.push(`${summary.updatedWords} söz täzelendi`);
      if (summary.addedTexts > 0) parts.push(`${summary.addedTexts} analiz edilen tekst`);
      if (summary.addedGrammar > 0) parts.push(`${summary.addedGrammar} grammatika soragy`);
      if (summary.addedChallengeTests > 0) parts.push(`${summary.addedChallengeTests} dereje synagy`);
      if (summary.addedChallengeAttempts > 0) parts.push(`${summary.addedChallengeAttempts} synag netijesi`);
      if (summary.importedStudyTime) parts.push('okuw wagty birleşdirildi');
      if (summary.importedGrammarProgress) parts.push('grammatika ösüşi birleşdirildi');

      setStatusMessage({
        type: 'success',
        text:
          parts.length > 0
            ? `Üstünlikli kabul edildi (öňki maglumatlaryň üstüne goşuldy): ${parts.join(', ')}. Ýatda saklanyldy we meýdança arassalandy.`
            : 'Maglumatlar eýýäm bar eken — dublikatlar goşulmady.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? `JSON nädogry formatda: ${err.message}`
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
        text: 'Faýly okap bolmady.',
      });
    }
  };

  const handleCopyBundle = async (
    kind: 'unknown' | 'all' | 'latest-text' | 'grammar',
    label: string
  ) => {
    let bundle;
    if (kind === 'unknown') {
      bundle = buildSyncBundle({
        type: 'words',
        words: words.filter((w) => w.status === 'unknown'),
      });
    } else if (kind === 'latest-text') {
      bundle = buildSyncBundle({
        type: 'text',
        texts: texts.slice(0, 1),
      });
    } else if (kind === 'grammar') {
      bundle = buildSyncBundle({
        type: 'grammar',
        grammarQuestions,
        challengeTests,
        challengeAttempts,
        grammarProgress,
      });
    } else {
      bundle = buildSyncBundle({
        type: 'bundle',
        words,
        texts,
        grammarQuestions,
        challengeTests,
        challengeAttempts,
        studyTime,
        grammarProgress,
      });
    }
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedType(label);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Buferä göçürmek başartmady, JSON faýl hökmünde ýüklemegi synap görüň.',
      });
    }
  };

  const handleDownloadBundle = (kind: 'unknown' | 'all' | 'grammar') => {
    const today = new Date().toISOString().slice(0, 10);
    if (kind === 'unknown') {
      const unknownWords = words.filter((w) => w.status === 'unknown');
      downloadJsonFile(
        buildSyncBundle({ type: 'words', words: unknownWords }),
        `dilci-bilmeyan-sozler-${today}.json`
      );
    } else if (kind === 'grammar') {
      downloadJsonFile(
        buildSyncBundle({
          type: 'grammar',
          grammarQuestions,
          challengeTests,
          challengeAttempts,
          grammarProgress,
        }),
        `dilci-grammatika-synaglar-${today}.json`
      );
    } else {
      downloadJsonFile(
        buildSyncBundle({
          type: 'bundle',
          words,
          texts,
          grammarQuestions,
          challengeTests,
          challengeAttempts,
          studyTime,
          grammarProgress,
        }),
        `dilci-doly-arhiv-${today}.json`
      );
    }
  };

  const unknownCount = words.filter((w) => w.status === 'unknown').length;

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <div className="max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Online ↔ Offline JSON Sinhronizasiýa
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          Online kompýuterde tapan täze sözleriňizi ýa-da PDF tekstleriňizi JSON görnüşinde göçürip alyň, offline kompýuteriňizde bolsa faýly taşlaň ýa-da göni tekstuň özüni şu ýere goýuň. Faýl ulanmazdan hem maglumatlaryňyz şobada ýatda saklanýar.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Import / Paste / Drop JSON (Offline Computer Receiver) */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              1. JSON Kabul Et (Offline kompýutere goşmak)
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Paste ýa-da .json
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
              .json faýly şu ýere süýräp taşlaň ýa-da saýlamak üçin basyň
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tek söz, sözler sanawy, tekst derňewi ýa-da doly arhiw awtomatik tanalýar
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
                Ýa-da JSON tekstini göni şu ýere goýuň (faýl saklamagyň geregi ýok):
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
                    // Clipboard permission might be denied; user can Ctrl+V directly
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>Buferden goý</span>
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
                  // Auto-import smoothly on valid JSON paste? Let user click or auto-fill cleanly
                  setTimeout(() => {
                    try {
                      JSON.parse(pasted);
                      handleImportText(pasted);
                    } catch {
                      // Leave in box for user inspection if malformed
                    }
                  }, 50);
                }
              }}
              placeholder='{"dilciSync": 1, "words": [ ... ]} — Bu ýere Ctrl+V bilen goýanyňyzda dogry JSON bolsa awtomatik goşular!'
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder:text-slate-600"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Goşulandan soň meýdança awtomat arassalanýar.
              </span>
              <button
                type="button"
                onClick={() => handleImportText(pasteInput)}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <FileJson className="h-4 w-4" />
                <span>JSON-y kabul et we goş</span>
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

        {/* Right: Export JSON (Online Computer Sender) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              2. JSON Döret we Göçür (Online kompýuterden)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Online kompýuterde tapan sözleriňizi ýa-da analiz edilen tekstleriňizi offline kompýutere geçirmek üçin göçüriň ýa-da ýükläň.
            </p>
          </div>

          {/* Export Unknown Words */}
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Bilmeýän sözlerim
              </h3>
              <span className="font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
                {unknownCount} söz
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Diňe öwrenmeli sözleriňizi terjimeleri, transkripsiýalary we mysallary bilen geçirýär.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyBundle('unknown', 'unknown')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
              >
                {copiedType === 'unknown' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'unknown' ? 'Göçürildi' : 'JSON göçür'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBundle('unknown')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.json ýükle</span>
              </button>
            </div>
          </div>

          {/* Export Latest Text */}
          {texts.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Soňky tekst: {texts[0].title}
                </h3>
                <span className="font-mono text-xs tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
                  {texts[0].sentences.length} sözlem
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Sözlem terjimeleri we söz başyna sözlük bilen bilelikde göçürýär.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyBundle('latest-text', 'latest-text')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
                >
                  {copiedType === 'latest-text' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedType === 'latest-text' ? 'Göçürildi' : 'Teksti JSON göçür'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Export Grammar Challenge Tests & Results */}
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Grammatika (Testler + Netijeler)
              </h3>
              <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                {challengeTests.length} synag · {challengeAttempts.length} netije
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Online kompýuterde döredilen täze Beginner → Advanced synaglary we TOEFL bal netijelerini offline kompýutere dublikatsyz geçirýär.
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
                <span>{copiedType === 'grammar' ? 'Göçürildi' : 'Grammatikany göçür'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBundle('grammar')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.json ýükle</span>
              </button>
            </div>
          </div>

          {/* Export Full Bundle */}
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Doly ätiýaçlyk nusga (Hemmesi)
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {words.length} söz · {texts.length} tekst · {challengeTests.length} synag
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Ähli sözler, analiz edilen tekstler, grammatika dereje synaglary we okuw wagty bir toplumda.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyBundle('all', 'all')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
              >
                {copiedType === 'all' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'all' ? 'Göçürildi' : 'Hemmesini göçür'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadBundle('all')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.json ýükle</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Offline Installation Guide */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131924]">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Offline kompýutere nähili gurnamaly?
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              1-nji usul: Brauzerden PWA hökmünde (iň aňsat)
            </h3>
            <p>
              Eger offline kompýuteriňiz diňe bir gezeklik internede birigip bilýän bolsa:
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm">
              <li>Google Chrome ýa-da Microsoft Edge brauzerinde şu saýty açyň.</li>
              <li>
                Ýokarky sag tarapdaky <strong>«Offline üçin gurna (App)»</strong> düwmesine ýa-da salgylar setirindäki gurnama nyşanyna basyň.
              </li>
              <li>
                Gurnalansoň internetsiz hem iş stolundan göni açylyp, sözlük, tekst okadyjy, oýunlar we JSON kabul ediş doly işleýär.
              </li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              2-nji usul: Hiç haçan internet bolmaýan kompýutere (USB arkaly)
            </h3>
            <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                Online kompýuterde taslamany ýükläp alyň we terminalda <code className="font-mono text-xs">npm install</code> hem-de <code className="font-mono text-xs">npm run build</code> ediň.
              </li>
              <li>
                Taýýar bolan taslama bukjasyny (ýa-da <code className="font-mono text-xs">dist/</code> + <code className="font-mono text-xs">node_modules/</code>) USB fleşka bilen offline kompýutere geçiriň (Node.js gurnalan bolmaly).
              </li>
              <li>
                Offline kompýuterde <code className="font-mono text-xs">npm start</code> (ýa-da <code className="font-mono text-xs">npx vite preview --port 3000</code>) işledip, brauzerde <code className="font-mono text-xs">http://localhost:3000</code> açyň we «Offline üçin gurna» basyň.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
