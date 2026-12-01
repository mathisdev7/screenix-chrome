import type { TranscriptWord } from "@/shared/captions";
import type { SpeechDownloads, SpeechReply, SpeechRequest } from "./speechMessages";
import type { SpeechLanguage, SpeechModelId } from "./speechModels";
import type { SpeechWindow } from "./speechWindows";

type Done = SpeechReply & { type: "done" };

interface Pending {
  resolve: (reply: Done) => void;
  reject: (error: Error) => void;
  onProgress?: (progress: number) => void;
}

export class SpeechEngine {
  private worker: Worker | null = null;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;

  status(): Promise<SpeechDownloads> {
    return this.request({ type: "status" }).then(requireDownloads);
  }

  download(model: SpeechModelId, onProgress: (progress: number) => void): Promise<SpeechDownloads> {
    return this.request({ type: "download", model }, onProgress).then(requireDownloads);
  }

  remove(model: SpeechModelId): Promise<SpeechDownloads> {
    return this.request({ type: "remove", model }).then(requireDownloads);
  }

  async transcribe(model: SpeechModelId, language: SpeechLanguage, terms: string, windows: SpeechWindow[], onProgress: (progress: number) => void): Promise<TranscriptWord[]> {
    const reply = await this.request({ type: "transcribe", model, language, terms, windows }, onProgress);
    return reply.words ?? [];
  }

  cancel() {
    this.worker?.terminate();
    this.worker = null;
    const error = new DOMException("Canceled", "AbortError");
    for (const { reject } of this.pending.values()) reject(error);
    this.pending.clear();
  }

  private request(request: SpeechRequest, onProgress?: (progress: number) => void): Promise<Done> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      this.start().postMessage({ ...request, id });
    });
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./speechWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<SpeechReply>) => {
      const pending = this.pending.get(data.id);
      if (!pending) return;
      if (data.type === "progress") return pending.onProgress?.(data.progress);
      this.pending.delete(data.id);
      if (data.type === "done") pending.resolve(data);
      else pending.reject(new Error(data.message));
    };
    worker.onerror = (event) => {
      this.cancel();
      console.error("Speech worker failed", event.message);
    };
    this.worker = worker;
    return worker;
  }
}

function requireDownloads(reply: Done): SpeechDownloads {
  if (!reply.downloads) throw new Error("The speech worker returned no model list.");
  return reply.downloads;
}
