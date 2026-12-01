import type { TranscriptWord } from "@/shared/captions";
import type { SpeechLanguage, SpeechModelId } from "./speechModels";
import type { SpeechWindow } from "./speechWindows";

export type SpeechRequest =
  | { type: "status" }
  | { type: "download"; model: SpeechModelId }
  | { type: "remove"; model: SpeechModelId }
  | { type: "transcribe"; model: SpeechModelId; language: SpeechLanguage; terms: string; windows: SpeechWindow[] };

export type SpeechDownloads = Record<SpeechModelId, boolean>;

export type SpeechReply =
  | { id: number; type: "progress"; progress: number }
  | { id: number; type: "done"; downloads?: SpeechDownloads; words?: TranscriptWord[] }
  | { id: number; type: "failed"; message: string };
