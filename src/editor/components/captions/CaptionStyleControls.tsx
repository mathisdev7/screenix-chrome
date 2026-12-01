import { CAPTION_SIZE_RANGE, DEFAULT_CAPTION_SETTINGS, type CaptionAnimation, type CaptionBackground, type CaptionLength, type CaptionSettings } from "@/shared/captions";
import type { SettingsPatch } from "@/shared/settings";
import { Section, SegmentedControl, SliderRow, SwitchRow } from "../controls";

const ANIMATIONS: readonly { value: CaptionAnimation; label: string }[] = [
  { value: "build", label: "Word by word" },
  { value: "highlight", label: "Highlight" },
];

const BACKGROUNDS: readonly { value: CaptionBackground; label: string }[] = [
  { value: "solid", label: "Solid" },
  { value: "glass", label: "Glass" },
  { value: "none", label: "None" },
];

const LENGTHS: readonly { value: CaptionLength; label: string }[] = [
  { value: "short", label: "Short lines" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long lines" },
];

const STYLE_KEYS = ["animation", "background", "size", "y", "length", "textColor", "backgroundColor", "highlightColor", "radius", "squircle"] as const;

function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="caption-swatch">
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
      <span className="caption-swatch-chip" style={{ background: value }} />
      <span>{label}</span>
    </label>
  );
}

export function CaptionStyleControls({ captions, onChange }: {
  captions: CaptionSettings;
  onChange: (patch: SettingsPatch, coalesceKey?: string) => void;
}) {
  const set = <K extends keyof CaptionSettings>(key: K) => (value: CaptionSettings[K]) =>
    onChange({ captions: { [key]: value } }, `captions.${key}`);
  const hasBackground = captions.background !== "none";
  const isDefault = STYLE_KEYS.every((key) => captions[key] === DEFAULT_CAPTION_SETTINGS[key]);
  const defaults = Object.fromEntries(STYLE_KEYS.map((key) => [key, DEFAULT_CAPTION_SETTINGS[key]]));

  return (
    <Section title="Style" onReset={() => onChange({ captions: defaults })} resetDisabled={isDefault}>
      <SegmentedControl label="Animation" options={ANIMATIONS} value={captions.animation} onChange={set("animation")} />
      <SegmentedControl label="Background" options={BACKGROUNDS} value={captions.background} onChange={set("background")} />
      <div className="caption-swatches">
        <Swatch label="Text" value={captions.textColor} onChange={set("textColor")} />
        {captions.animation === "highlight" && <Swatch label="Spoken" value={captions.highlightColor} onChange={set("highlightColor")} />}
        {hasBackground && <Swatch label="Fill" value={captions.backgroundColor} onChange={set("backgroundColor")} />}
      </div>
      <SliderRow
        label="Size"
        value={captions.size}
        min={CAPTION_SIZE_RANGE.min}
        max={CAPTION_SIZE_RANGE.max}
        step={1}
        onChange={set("size")}
        format={(size) => `${Math.round(size)}`}
      />
      {hasBackground && (
        <SliderRow label="Roundness" value={captions.radius} min={0} max={1} step={0.01} onChange={set("radius")} format={(radius) => `${Math.round(radius * 100)}%`} />
      )}
      {hasBackground && captions.radius > 0 && <SwitchRow label="Squircle corners" checked={captions.squircle} onChange={set("squircle")} />}
      <SliderRow
        label="Height"
        value={1 - captions.y}
        min={0}
        max={1}
        step={0.01}
        onChange={(height) => set("y")(1 - height)}
        format={(height) => `${Math.round(height * 100)}%`}
      />
      <SegmentedControl label="Line length" options={LENGTHS} value={captions.length} onChange={set("length")} />
    </Section>
  );
}
