export type EnglishAccent = 'en-US' | 'en-GB' | 'en-AU' | 'en-IN';

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getAvailableEnglishVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('en'));
}

function getEnglishVoice(accent?: EnglishAccent): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const targetLang = accent || 'en-US';
  return (
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase() && v.localService) ||
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()) && v.localService) ||
    voices.find((v) => v.lang === 'en-US' && v.localService) ||
    voices.find((v) => v.lang === 'en-GB' && v.localService) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-')) ||
    null
  );
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakEnglish(
  text: string,
  options?: {
    rate?: number;
    accent?: EnglishAccent;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): void {
  if (!isSpeechSupported() || !text.trim()) {
    options?.onError?.();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = options?.accent || 'en-US';
  utterance.rate = options?.rate ?? 0.95;
  utterance.pitch = 1;

  const voice = getEnglishVoice(options?.accent);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }

  utterance.onstart = () => options?.onStart?.();
  utterance.onend = () => options?.onEnd?.();
  utterance.onerror = () => options?.onError?.();

  window.speechSynthesis.speak(utterance);
}

export function speakSentencesSequentially(
  sentences: string[],
  options: {
    rate?: number;
    accent?: EnglishAccent;
    getAccent?: () => EnglishAccent;
    startIndex?: number;
    pauseBetweenMs?: number;
    getRate?: () => number;
    onSentenceStart: (index: number) => void;
    onComplete: () => void;
    shouldContinue: () => boolean;
  }
): void {
  if (!isSpeechSupported() || !sentences.length) {
    options.onComplete();
    return;
  }

  window.speechSynthesis.cancel();

  const playIndex = (idx: number) => {
    if (!options.shouldContinue() || idx >= sentences.length) {
      options.onComplete();
      return;
    }

    const line = sentences[idx].trim();
    if (!line) {
      playIndex(idx + 1);
      return;
    }

    options.onSentenceStart(idx);
    const chosenAccent = options.getAccent ? options.getAccent() : (options.accent || 'en-US');
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = chosenAccent;
    utterance.rate = options.getRate ? options.getRate() : (options.rate ?? 0.95);
    const voice = getEnglishVoice(chosenAccent);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }

    utterance.onend = () => {
      if (!options.shouldContinue()) {
        options.onComplete();
        return;
      }
      const pause = options.pauseBetweenMs ?? 0;
      if (pause > 0 && idx + 1 < sentences.length) {
        setTimeout(() => {
          if (options.shouldContinue()) {
            playIndex(idx + 1);
          }
        }, pause);
      } else {
        playIndex(idx + 1);
      }
    };
    utterance.onerror = () => {
      options.onComplete();
    };

    window.speechSynthesis.speak(utterance);
  };

  playIndex(Math.max(0, options.startIndex ?? 0));
}
