import type { CaptionAnimation, CaptionSettings } from "@/shared/captions";

export const CAPTION_REFERENCE_HEIGHT = 1080;
export const CAPTION_FONT_WEIGHT = 600;

export interface CaptionPaint {
  color: string;
  opacity: number;
}

export interface CaptionLook {
  animation: CaptionAnimation;
  highlightColor: string | null;
  fontSize: number;
  textColor: string;
  wordGap: number;
  padX: number;
  padY: number;
  radius: number;
  squircle: boolean;
  lineHeight: number;
  centerY: number;
  rise: number;
  fill: CaptionPaint | null;
  border: (CaptionPaint & { width: number }) | null;
  backdropBlur: number;
  shadow: { opacity: number; blur: number; offsetY: number } | null;
}

export function resolveCaptionLook(settings: CaptionSettings): CaptionLook {
  const fontSize = settings.size;
  const padY = fontSize * 0.2;
  const lineHeight = fontSize * 1.25;
  const base = {
    animation: settings.animation,
    highlightColor: settings.animation === "highlight" ? settings.highlightColor : null,
    fontSize,
    textColor: settings.textColor,
    wordGap: fontSize * 0.26,
    padX: fontSize * 0.42,
    padY,
    radius: settings.radius * (lineHeight / 2 + padY),
    squircle: settings.squircle,
    lineHeight,
    centerY: settings.y,
    rise: fontSize * 0.16,
  };
  if (settings.background === "glass") {
    return {
      ...base,
      fill: { color: settings.backgroundColor, opacity: 0.42 },
      border: { color: "#ffffff", opacity: 0.22, width: Math.max(1, fontSize * 0.035) },
      backdropBlur: fontSize * 0.4,
      shadow: { opacity: 0.35, blur: fontSize * 0.12, offsetY: fontSize * 0.02 },
    };
  }
  if (settings.background === "none") {
    return {
      ...base,
      fill: null,
      border: null,
      backdropBlur: 0,
      shadow: { opacity: 0.8, blur: fontSize * 0.3, offsetY: fontSize * 0.04 },
    };
  }
  return { ...base, fill: { color: settings.backgroundColor, opacity: 0.82 }, border: null, backdropBlur: 0, shadow: null };
}

export function captionPillHeight(look: CaptionLook): number {
  return look.lineHeight + look.padY * 2;
}
