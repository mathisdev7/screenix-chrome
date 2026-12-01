export type SpeechModelId = "base" | "small";

export interface SpeechModel {
  id: SpeechModelId;
  name: string;
  detail: string;
  repo: string;
  bytes: number;
}

export const SPEECH_MODELS: readonly SpeechModel[] = [
  { id: "small", name: "Accurate", detail: "Recommended", repo: "onnx-community/whisper-small_timestamped", bytes: 586_000_000 },
  { id: "base", name: "Fast", detail: "Quicker, more mistakes", repo: "onnx-community/whisper-base_timestamped", bytes: 206_000_000 },
];

export const SPEECH_LANGUAGES = [
  { value: "en", label: "English" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "es", label: "Spanish" },
  { value: "it", label: "Italian" },
  { value: "pt", label: "Portuguese" },
  { value: "nl", label: "Dutch" },
  { value: "pl", label: "Polish" },
  { value: "ru", label: "Russian" },
  { value: "uk", label: "Ukrainian" },
  { value: "tr", label: "Turkish" },
  { value: "ar", label: "Arabic" },
  { value: "hi", label: "Hindi" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
] as const;

export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number]["value"];

export function speechModel(id: SpeechModelId): SpeechModel {
  return SPEECH_MODELS.find((model) => model.id === id) ?? SPEECH_MODELS[0];
}

export function browserSpeechLanguage(): SpeechLanguage {
  const code = navigator.language.slice(0, 2).toLowerCase();
  return SPEECH_LANGUAGES.find((language) => language.value === code)?.value ?? "en";
}
