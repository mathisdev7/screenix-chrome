import { env, pipeline, type AutomaticSpeechRecognitionPipeline, type ProgressInfo } from "@huggingface/transformers";
import type { TranscriptWord } from "@/shared/captions";
import ortFactoryUrl from "../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url";
import ortBinaryUrl from "../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url";
import type { SpeechDownloads, SpeechReply, SpeechRequest } from "./speechMessages";
import { SPEECH_MODELS, speechModel, type SpeechLanguage, type SpeechModel, type SpeechModelId } from "./speechModels";
import { SPEECH_SAMPLE_RATE, type SpeechWindow } from "./speechWindows";

const TASK = "automatic-speech-recognition";
const DTYPE = { encoder_model: "fp32", decoder_model_merged: "q4" } as const;
const WEIGHT_FILES = ["onnx/encoder_model.onnx", "onnx/decoder_model_merged_q4.onnx"];
const CACHE_NAME = "transformers-cache";
const GPU_WINDOWS_PER_SESSION = 4;
const PROMPT_START = "<|startofprev|>";
const MAX_PROMPT_TOKENS = 200;

type Device = "webgpu" | "wasm";

if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = { mjs: ortFactoryUrl, wasm: ortBinaryUrl };
env.allowLocalModels = false;

function modelUrl({ repo }: SpeechModel, file = ""): string {
  return `${env.remoteHost}${repo}/resolve/main/${file}`;
}

async function isDownloaded(model: SpeechModel): Promise<boolean> {
  const cache = await caches.open(CACHE_NAME);
  const found = await Promise.all(WEIGHT_FILES.map((file) => cache.match(modelUrl(model, file))));
  return found.every(Boolean);
}

async function downloads(): Promise<SpeechDownloads> {
  const entries = await Promise.all(SPEECH_MODELS.map(async (model) => [model.id, await isDownloaded(model).catch(() => false)] as const));
  return Object.fromEntries(entries) as SpeechDownloads;
}

async function removeModel(model: SpeechModel) {
  const cache = await caches.open(CACHE_NAME);
  const stored = await cache.keys();
  await Promise.all(stored.filter((request) => request.url.startsWith(modelUrl(model))).map((request) => cache.delete(request)));
}

function downloadProgress(model: SpeechModel, onProgress: (progress: number) => void) {
  const loadedByFile = new Map<string, number>();
  return (event: ProgressInfo) => {
    if (event.status !== "progress") return;
    loadedByFile.set(event.file, event.loaded);
    let loaded = 0;
    for (const bytes of loadedByFile.values()) loaded += bytes;
    onProgress(Math.min(1, loaded / model.bytes));
  };
}

async function hasGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  return gpu ? (await gpu.requestAdapter().catch(() => null)) !== null : false;
}

let devicePromise: Promise<Device> | null = null;

function preferredDevice(): Promise<Device> {
  devicePromise ??= hasGpu().then((gpu) => (gpu ? "webgpu" : "wasm"));
  return devicePromise;
}

let loaded: { model: SpeechModelId; device: Device; transcriber: AutomaticSpeechRecognitionPipeline } | null = null;

async function unload() {
  const current = loaded;
  loaded = null;
  await current?.transcriber.dispose();
}

async function load(model: SpeechModelId, onProgress: (progress: number) => void): Promise<AutomaticSpeechRecognitionPipeline> {
  if (loaded?.model === model) return loaded.transcriber;
  await unload();
  const create = (device: Device) =>
    pipeline(TASK, speechModel(model).repo, { device, dtype: DTYPE, progress_callback: downloadProgress(speechModel(model), onProgress) });
  let device = await preferredDevice();
  const transcriber = await create(device).catch((error: unknown) => {
    if (device === "wasm") throw error;
    device = "wasm";
    devicePromise = Promise.resolve(device);
    return create(device);
  });
  loaded = { model, device, transcriber };
  return transcriber;
}

interface WhisperTokens {
  decoder_start_token_id: number;
  lang_to_id: Record<string, number>;
  task_to_id: Record<string, number>;
}

function promptedStart(transcriber: AutomaticSpeechRecognitionPipeline, language: SpeechLanguage, terms: string): number[] | null {
  const config = transcriber.model.generation_config as unknown as WhisperTokens | null;
  const [promptStart] = transcriber.tokenizer.encode(PROMPT_START, { add_special_tokens: false });
  const language_id = config?.lang_to_id[`<|${language}|>`];
  if (!config || promptStart === undefined || language_id === undefined) return null;
  const prompt = transcriber.tokenizer.encode(` ${terms}`, { add_special_tokens: false }).slice(0, MAX_PROMPT_TOKENS);
  return [promptStart, ...prompt, config.decoder_start_token_id, language_id, config.task_to_id.transcribe];
}

function promptText(terms: string): string {
  const text = terms.trim().replace(/\s+/g, " ").replace(/[,;:]+$/, "");
  return !text || /[.!?。！？]$/.test(text) ? text : `${text}.`;
}

function withoutPrompt<T extends { text: string }>(chunks: T[], terms: string): T[] {
  const prompt = terms.replace(/\s+/g, "");
  let echoed = "";
  let count = 0;
  while (count < chunks.length && prompt.startsWith(echoed + chunks[count].text.trim())) echoed += chunks[count++].text.trim();
  return echoed === prompt ? chunks.slice(count) : chunks;
}

async function transcribeWindow(transcriber: AutomaticSpeechRecognitionPipeline, window: SpeechWindow, language: SpeechLanguage, terms: string): Promise<TranscriptWord[]> {
  const length = window.samples.length / SPEECH_SAMPLE_RATE;
  const start = terms ? promptedStart(transcriber, language, terms) : null;
  const output = await transcriber(window.samples, {
    return_timestamps: "word",
    language,
    task: "transcribe",
    no_repeat_ngram_size: 6,
    ...(start && { decoder_input_ids: start }),
  });
  const result = Array.isArray(output) ? output[0] : output;
  return withoutPrompt(result.chunks ?? [], start ? terms : "")
    .filter((chunk) => chunk.timestamp[0] < length)
    .map((chunk) => ({
      text: chunk.text.trim(),
      start: window.start + chunk.timestamp[0],
      end: window.start + Math.min(chunk.timestamp[1] ?? chunk.timestamp[0], length),
    }));
}

async function transcribe(model: SpeechModelId, language: SpeechLanguage, terms: string, windows: SpeechWindow[], onProgress: (progress: number) => void): Promise<TranscriptWord[]> {
  const total = windows.reduce((sum, window) => sum + window.samples.length, 0);
  const words: TranscriptWord[] = [];
  let done = 0;
  for (const [index, window] of windows.entries()) {
    if (loaded?.device === "webgpu" && index > 0 && index % GPU_WINDOWS_PER_SESSION === 0) await unload();
    words.push(...(await transcribeWindow(await load(model, () => undefined), window, language, terms)));
    done += window.samples.length;
    onProgress(done / total);
  }
  return words;
}

async function handle(request: SpeechRequest, onProgress: (progress: number) => void): Promise<Omit<SpeechReply & { type: "done" }, "id" | "type">> {
  switch (request.type) {
    case "status":
      return { downloads: await downloads() };
    case "download":
      await load(request.model, onProgress);
      return { downloads: await downloads() };
    case "remove":
      if (loaded?.model === request.model) await unload();
      await removeModel(speechModel(request.model));
      return { downloads: await downloads() };
    case "transcribe":
      return { words: await transcribe(request.model, request.language, promptText(request.terms), request.windows, onProgress) };
  }
}

function reply(message: SpeechReply) {
  self.postMessage(message);
}

let queue: Promise<void> = Promise.resolve();

self.onmessage = ({ data }: MessageEvent<SpeechRequest & { id: number }>) => {
  const { id } = data;
  queue = queue.then(() =>
    handle(data, (progress) => reply({ id, type: "progress", progress })).then(
      (result) => reply({ id, type: "done", ...result }),
      (error: unknown) => reply({ id, type: "failed", message: error instanceof Error ? error.message : String(error) }),
    ),
  );
};
