import { Dialog } from "@base-ui/react/dialog";
import { IconRefresh, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { SPEECH_LANGUAGES } from "@/captions/speechModels";
import type { CaptionLine } from "@/render/captions/phrases";
import type { CaptionSettings, TranscriptWord } from "@/shared/captions";
import type { SettingsPatch } from "@/shared/settings";
import type { CaptionGenerator } from "../../hooks/useCaptionGenerator";
import type { PlaybackClock } from "../../playback/PlaybackClock";
import { CaptionStyleControls } from "../captions/CaptionStyleControls";
import { CaptionTranscript } from "../captions/CaptionTranscript";
import { SpeechModelList } from "../captions/SpeechModelList";
import { ActionButton, Section, SectionHeader, SelectField, SwitchRow } from "../controls";

const SECONDARY_BUTTON = "min-h-[38px] w-full rounded-[9px] border px-3 text-[12px] font-medium transition-colors hover:bg-accent/70";

function Note({ children }: { children: string }) {
  return <p className="text-[11px] leading-snug text-muted-foreground">{children}</p>;
}

function TranscribeProgress({ progress, onCancel }: { progress: number; onCancel: () => void }) {
  const started = progress > 0;
  return (
    <div className="caption-progress-card" role="status">
      <div className="flex items-center justify-between gap-3 text-[12px]">
        <span className="text-foreground">{started ? "Listening to the recording…" : "Loading the model…"}</span>
        <span className="flex items-center gap-3">
          {started && <span className="tabular-nums text-muted-foreground">{Math.round(progress * 100)}%</span>}
          <button type="button" className="text-[11px] font-medium text-ring hover:text-ring/80" onClick={onCancel}>Cancel</button>
        </span>
      </div>
      <div className="caption-progress-track">
        <div className="caption-progress-fill" data-indeterminate={!started || undefined} style={started ? { width: `${progress * 100}%` } : undefined} />
      </div>
      <Note>This runs on your device. You can keep editing while it works.</Note>
    </div>
  );
}

function TranscriptionFields({ generator }: { generator: CaptionGenerator }) {
  return (
    <>
      <Section title="Speech model">
        <SpeechModelList generator={generator} />
      </Section>
      <Section title="Spoken language">
        <SelectField label="Spoken language" value={generator.language} options={SPEECH_LANGUAGES} onChange={generator.setLanguage} />
      </Section>
      <Section title="Names and terms">
        <input
          type="text"
          className="sidebar-input h-[38px] w-full bg-[var(--control-well)] px-3 shadow-[var(--control-inset)] outline-none placeholder:text-muted-foreground"
          aria-label="Names and terms"
          placeholder="Your product, company, people's names"
          maxLength={300}
          spellCheck={false}
          value={generator.terms}
          onChange={(event) => generator.setTerms(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()}
        />
        <Note>Optional. Unusual words written the way they should appear, separated by commas.</Note>
      </Section>
    </>
  );
}

function generateLabel(generator: CaptionGenerator, ready: string): string {
  if (generator.downloads === null) return "Checking the model…";
  return generator.downloads[generator.model] ? ready : "Download the model first";
}

function canGenerate(generator: CaptionGenerator): boolean {
  return generator.downloads?.[generator.model] === true && generator.job === null;
}

function GenerateForm({ generator }: { generator: CaptionGenerator }) {
  return (
    <div className="space-y-5">
      <TranscriptionFields generator={generator} />
      <Note>Captions are made on this device and nothing is uploaded. A model downloads once and stays in this browser.</Note>
      {generator.error && <p role="alert" className="text-[11px] leading-snug text-destructive">{generator.error}</p>}
      <ActionButton disabled={!canGenerate(generator)} onClick={generator.generate}>{generateLabel(generator, "Generate captions")}</ActionButton>
    </div>
  );
}

function RetranscribeDialog({ open, onOpenChange, generator }: { open: boolean; onOpenChange: (open: boolean) => void; generator: CaptionGenerator }) {
  const replace = () => {
    onOpenChange(false);
    generator.generate();
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Popup className="screenix-editor fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[400px] -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-xl border bg-background p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-[15px] font-semibold">Transcribe again</Dialog.Title>
            <Dialog.Close className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-accent/70 hover:text-foreground" aria-label="Close">
              <IconX size={15} stroke={1.8} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-[12px] leading-snug text-muted-foreground">
            Try the other model, another language or add names it got wrong. The new captions replace the current ones, including your text fixes. Undo brings them back.
          </Dialog.Description>
          <TranscriptionFields generator={generator} />
          <div className="flex gap-2 pt-1">
            <ActionButton disabled={!canGenerate(generator)} onClick={replace}>{generateLabel(generator, "Replace captions")}</ActionButton>
            <Dialog.Close className={SECONDARY_BUTTON}>Cancel</Dialog.Close>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function CaptionsPanel({ generator, captions, words, lines, clock, onChange }: {
  generator: CaptionGenerator;
  captions: CaptionSettings;
  words: readonly TranscriptWord[];
  lines: readonly CaptionLine[];
  clock: PlaybackClock;
  onChange: (patch: SettingsPatch, coalesceKey?: string) => void;
}) {
  const [retranscribing, setRetranscribing] = useState(false);
  const transcribing = generator.job?.kind === "transcribe" ? generator.job : null;
  const progress = transcribing && <TranscribeProgress progress={transcribing.progress} onCancel={generator.cancel} />;

  if (words.length === 0) {
    if (!generator.hasAudio) {
      return (
        <Section title="Captions">
          <Note>This recording has no audio to caption. Choose a microphone in the Screenix popup before recording.</Note>
        </Section>
      );
    }
    return progress || <GenerateForm generator={generator} />;
  }

  return (
    <div className="space-y-5">
      {progress}
      <SwitchRow label="Show captions" checked={captions.enabled} onChange={(enabled) => onChange({ captions: { enabled } })} />
      {captions.enabled && <CaptionStyleControls captions={captions} onChange={onChange} />}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <SectionHeader title="Transcript" />
          {!transcribing && (
            <button type="button" className="caption-model-button" onClick={() => setRetranscribing(true)}>
              <IconRefresh size={13} stroke={1.8} />
              Transcribe again
            </button>
          )}
        </div>
        {generator.error && !transcribing && <p role="alert" className="text-[11px] leading-snug text-destructive">{generator.error}</p>}
        <CaptionTranscript lines={lines} words={words} clock={clock} onChange={(transcript) => onChange({ transcript })} />
        <Note>Double-click a line to fix its text. Click a word to jump to it.</Note>
      </section>
      <RetranscribeDialog open={retranscribing} onOpenChange={setRetranscribing} generator={generator} />
    </div>
  );
}
