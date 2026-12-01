export type CaptionBackground = "solid" | "glass" | "none";
export type CaptionLength = "short" | "medium" | "long";
export type CaptionAnimation = "build" | "highlight";

export interface CaptionSettings {
  enabled: boolean;
  animation: CaptionAnimation;
  background: CaptionBackground;
  size: number;
  y: number;
  length: CaptionLength;
  textColor: string;
  backgroundColor: string;
  highlightColor: string;
  radius: number;
  squircle: boolean;
}

export interface TranscriptWord {
  text: string;
  start: number;
  end: number;
}

export const CAPTION_SIZE_RANGE = { min: 24, max: 72 } as const;

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  enabled: true,
  animation: "build",
  background: "solid",
  size: 40,
  y: 0.85,
  length: "medium",
  textColor: "#ffffff",
  backgroundColor: "#0b0b0d",
  highlightColor: "#ffffff",
  radius: 0.9,
  squircle: true,
};
