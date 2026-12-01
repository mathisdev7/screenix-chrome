import { useCallback, useEffect, useState } from "react";
import { speechSamples, speechTrack } from "@/captions/speechAudio";
import { SpeechEngine } from "@/captions/speechEngine";
import type { SpeechDownloads } from "@/captions/speechMessages";
import { browserSpeechLanguage, SPEECH_LANGUAGES, SPEECH_MODELS, type SpeechLanguage, type SpeechModelId } from "@/captions/speechModels";
import { speechWindows } from "@/captions/speechWindows";
import { snapWordsToSpeech } from "@/captions/wordOnsets";
import type { LoadedAudioTrack } from "@/render/audioTracks";
import type { TranscriptWord } from "@/shared/captions";
import { cleanTranscript } from "../lib/transcript";

const MODEL_KEY = "screenix-speech-model";
const LANGUAGE_KEY = "screenix-speech-language";
const TERMS_KEY = "screenix-speech-terms";
const NO_SPEECH = "No speech was found in this recording.";

export type CaptionJob =
  | { kind: "download"; model: SpeechModelId; progress: number }
  | { kind: "transcribe"; progress: number };

export interface CaptionGenerator {
  hasAudio: boolean;
  model: SpeechModelId;
  language: SpeechLanguage;
  terms: string;
  downloads: SpeechDownloads | null;
  job: CaptionJob | null;
  error: string | null;
  setModel: (model: SpeechModelId) => void;
  setLanguage: (language: SpeechLanguage) => void;
  setTerms: (terms: string) => void;
  download: (model: SpeechModelId) => void;
  remove: (model: SpeechModelId) => void;
  generate: () => void;
  cancel: () => void;
}

function storedModel(): SpeechModelId {
  const stored = localStorage.getItem(MODEL_KEY);
  return SPEECH_MODELS.find((model) => model.id === stored)?.id ?? SPEECH_MODELS[0].id;
}

function storedLanguage(): SpeechLanguage {
  const stored = localStorage.getItem(LANGUAGE_KEY);
  return SPEECH_LANGUAGES.find((language) => language.value === stored)?.value ?? browserSpeechLanguage();
}

function isCancel(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useCaptionGenerator(tracks: readonly LoadedAudioTrack[], onWords: (words: TranscriptWord[]) => void): CaptionGenerator {
  const [engine] = useState(() => new SpeechEngine());
  const [model, setModelState] = useState(storedModel);
  const [language, setLanguageState] = useState(storedLanguage);
  const [terms, setTermsState] = useState(() => localStorage.getItem(TERMS_KEY) ?? "");
  const [downloads, setDownloads] = useState<SpeechDownloads | null>(null);
  const [job, setJob] = useState<CaptionJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const track = speechTrack(tracks);

  const refresh = useCallback(() => {
    engine.status().then(setDownloads, (reason: unknown) => {
      if (!isCancel(reason)) setDownloads({ base: false, small: false });
    });
  }, [engine]);

  useEffect(() => {
    refresh();
    return () => engine.cancel();
  }, [engine, refresh]);

  const run = useCallback(async (start: CaptionJob, work: () => Promise<void>) => {
    setError(null);
    setJob(start);
    try {
      await work();
    } catch (reason) {
      if (!isCancel(reason)) setError(messageOf(reason));
    } finally {
      setJob(null);
    }
  }, []);

  const setModel = useCallback((next: SpeechModelId) => {
    localStorage.setItem(MODEL_KEY, next);
    setModelState(next);
  }, []);

  const setLanguage = useCallback((next: SpeechLanguage) => {
    localStorage.setItem(LANGUAGE_KEY, next);
    setLanguageState(next);
  }, []);

  const setTerms = useCallback((next: string) => {
    localStorage.setItem(TERMS_KEY, next);
    setTermsState(next);
  }, []);

  const download = useCallback((target: SpeechModelId) => {
    setModel(target);
    void run({ kind: "download", model: target, progress: 0 }, async () => {
      setDownloads(await engine.download(target, (progress) => setJob({ kind: "download", model: target, progress })));
    });
  }, [engine, run, setModel]);

  const remove = useCallback((target: SpeechModelId) => {
    engine.remove(target).then(setDownloads, (reason: unknown) => {
      if (!isCancel(reason)) setError(messageOf(reason));
    });
  }, [engine]);

  const generate = useCallback(() => {
    if (!track) return;
    void run({ kind: "transcribe", progress: 0 }, async () => {
      const samples = await speechSamples(track);
      const windows = speechWindows(samples);
      if (windows.length === 0) throw new Error(NO_SPEECH);
      const heard = await engine.transcribe(model, language, terms, windows, (progress) => setJob({ kind: "transcribe", progress }));
      const words = cleanTranscript(snapWordsToSpeech(heard, samples).map((word) => ({ ...word, start: word.start + track.info.startT, end: word.end + track.info.startT })));
      if (words.length === 0) throw new Error(NO_SPEECH);
      onWords(words);
    });
  }, [engine, run, track, model, language, terms, onWords]);

  const cancel = useCallback(() => {
    engine.cancel();
    refresh();
  }, [engine, refresh]);

  return { hasAudio: track !== null, model, language, terms, downloads, job, error, setModel, setLanguage, setTerms, download, remove, generate, cancel };
}
