import { IconDownload, IconTrash } from "@tabler/icons-react";
import { SPEECH_MODELS, type SpeechModel } from "@/captions/speechModels";
import type { CaptionGenerator } from "../../hooks/useCaptionGenerator";

function ModelRow({ model, generator }: { model: SpeechModel; generator: CaptionGenerator }) {
  const { downloads, job } = generator;
  const selected = generator.model === model.id;
  const downloaded = downloads?.[model.id] === true;
  const downloading = job?.kind === "download" && job.model === model.id ? job : null;
  const status = downloading
    ? `Downloading… ${Math.round(downloading.progress * 100)}%`
    : `${model.detail} · ${downloaded ? "Downloaded" : `${Math.round(model.bytes / 1_000_000)} MB`}`;

  return (
    <div className="caption-model" data-selected={selected || undefined}>
      <button type="button" className="caption-model-choice" aria-pressed={selected} onClick={() => generator.setModel(model.id)}>
        <span className="caption-model-radio" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-medium text-foreground">{model.name}</span>
          <span className="mt-0.5 block truncate text-[11px] tabular-nums text-muted-foreground">{status}</span>
        </span>
      </button>
      {downloading && (
        <button type="button" className="caption-model-button" onClick={generator.cancel}>Cancel</button>
      )}
      {!downloading && downloaded && (
        <button type="button" className="caption-model-icon" title="Delete this model" aria-label={`Delete the ${model.name} model`} onClick={() => generator.remove(model.id)}>
          <IconTrash size={14} stroke={1.8} />
        </button>
      )}
      {!downloading && downloads !== null && !downloaded && (
        <button type="button" className="caption-model-button" disabled={job !== null} onClick={() => generator.download(model.id)}>
          <IconDownload size={13} stroke={1.8} />
          Download
        </button>
      )}
    </div>
  );
}

export function SpeechModelList({ generator }: { generator: CaptionGenerator }) {
  const downloading = generator.job?.kind === "download" ? generator.job : null;
  return (
    <div className="space-y-1.5">
      {SPEECH_MODELS.map((model) => <ModelRow key={model.id} model={model} generator={generator} />)}
      {downloading && (
        <div className="caption-progress-track" role="progressbar" aria-label="Model download" aria-valuenow={Math.round(downloading.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="caption-progress-fill" style={{ width: `${downloading.progress * 100}%` }} />
        </div>
      )}
    </div>
  );
}
