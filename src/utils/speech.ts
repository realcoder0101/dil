export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function getEnglishVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang === 'en-US' && v.localService) ||
    voices.find((v) => v.lang === 'en-GB' && v.localService) ||
    voices.find((v) => v.lang.startsWith('en-')) ||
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
  utterance.lang = 'en-US';
  utterance.rate = options?.rate ?? 0.95;
  utterance.pitch = 1;

  const voice = getEnglishVoice();
  if (voice) {
    utterance.voice = voice;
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
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = 'en-US';
    utterance.rate = options.getRate ? options.getRate() : (options.rate ?? 0.95);
    const voice = getEnglishVoice();
    if (voice) utterance.voice = voice;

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
