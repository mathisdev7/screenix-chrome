import type { CaptionSettings, TranscriptWord } from "@/shared/captions";
import { renderFont } from "../font";
import { roundedShapePath, type Rect, type Size } from "../geometry";
import { CAPTION_FONT_WEIGHT, CAPTION_REFERENCE_HEIGHT, resolveCaptionLook, type CaptionLook } from "./look";
import { buildCaptionLines, type CaptionLine } from "./phrases";
import {
  buildCaptionTimeline,
  findPillSegment,
  pillFrame,
  visibleLines,
  wordHighlight,
  wordOpacity,
  wordRise,
  wordSpoken,
  type CaptionPillFrame,
  type CaptionTimeline,
} from "./timeline";

const UPCOMING_OPACITY = 0.55;

type Context2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgba(hex: string, opacity: number): string {
  return `rgba(${channels(hex).join(", ")}, ${opacity})`;
}

function mixColors(from: string, to: string, amount: number): string {
  if (amount <= 0) return from;
  if (amount >= 1) return to;
  const start = channels(from);
  const end = channels(to);
  return `rgb(${start.map((channel, index) => Math.round(channel + (end[index] - channel) * amount)).join(", ")})`;
}

function measureWith(ctx: OffscreenCanvasRenderingContext2D) {
  const widths = new Map<string, number>();
  return (text: string, look: CaptionLook): number => {
    let width = widths.get(text);
    if (width === undefined) {
      ctx.font = renderFont(CAPTION_FONT_WEIGHT, look.fontSize);
      width = ctx.measureText(text).width;
      widths.set(text, width);
    }
    return width;
  };
}

export class CaptionLayer {
  private constructor(
    readonly lines: readonly CaptionLine[],
    private readonly timeline: CaptionTimeline,
    private readonly look: CaptionLook,
    private readonly frameWidth: number,
  ) {}

  static build(words: readonly TranscriptWord[], settings: CaptionSettings, aspect: number): CaptionLayer | null {
    const ctx = new OffscreenCanvas(1, 1).getContext("2d");
    if (!ctx || words.length === 0) return null;
    const look = resolveCaptionLook(settings);
    const lines = buildCaptionLines(words, settings, look, aspect, measureWith(ctx));
    return new CaptionLayer(lines, buildCaptionTimeline(lines, look), look, CAPTION_REFERENCE_HEIGHT * aspect);
  }

  paint(ctx: Context2D, output: Size, time: number) {
    const lines = visibleLines(this.timeline, time);
    const pillIndex = findPillSegment(this.timeline.pills, time);
    if (lines.length === 0 && pillIndex < 0) return;
    const { look } = this;
    const scale = output.height / CAPTION_REFERENCE_HEIGHT;

    ctx.save();
    ctx.translate((output.width - this.frameWidth * scale) / 2, 0);
    ctx.scale(scale, scale);
    const deviceScale = ctx.getTransform().a;
    if (pillIndex >= 0 && (look.fill || look.border)) this.paintPill(ctx, pillFrame(this.timeline.pills[pillIndex], time), deviceScale);

    ctx.font = renderFont(CAPTION_FONT_WEIGHT, look.fontSize);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (look.shadow) {
      ctx.shadowColor = `rgba(0, 0, 0, ${look.shadow.opacity})`;
      ctx.shadowBlur = look.shadow.blur * deviceScale;
      ctx.shadowOffsetY = look.shadow.offsetY * deviceScale;
    }
    for (const line of lines) {
      for (const word of line.words) {
        const opacity = wordOpacity(word, time);
        if (opacity <= 0) continue;
        ctx.globalAlpha = opacity * (UPCOMING_OPACITY + (1 - UPCOMING_OPACITY) * wordSpoken(word, time));
        ctx.fillStyle = look.highlightColor ? mixColors(look.textColor, look.highlightColor, wordHighlight(word, time)) : look.textColor;
        ctx.fillText(word.text, word.cx, word.cy + look.rise * wordRise(word, time));
      }
    }
    ctx.restore();
  }

  private paintPill(ctx: Context2D, frame: CaptionPillFrame, deviceScale: number) {
    if (frame.opacity <= 0) return;
    const { look } = this;
    const rect: Rect = { x: frame.cx - frame.width / 2, y: frame.cy - frame.height / 2, width: frame.width, height: frame.height };
    const shape = roundedShapePath(rect, Math.min(look.radius, rect.width / 2), look.squircle);
    ctx.save();
    ctx.clip(shape);
    ctx.globalAlpha = frame.opacity;
    if (look.backdropBlur > 0) this.paintBackdrop(ctx, rect, look.backdropBlur * deviceScale);
    if (look.fill) {
      ctx.fillStyle = rgba(look.fill.color, look.fill.opacity);
      ctx.fill(shape);
    }
    if (look.border) {
      ctx.strokeStyle = rgba(look.border.color, look.border.opacity);
      ctx.lineWidth = look.border.width * 2;
      ctx.stroke(shape);
    }
    ctx.restore();
  }

  private paintBackdrop(ctx: Context2D, rect: Rect, blur: number) {
    const transform = ctx.getTransform();
    const margin = Math.ceil(blur * 2);
    const x = Math.max(0, Math.floor(transform.e + rect.x * transform.a) - margin);
    const y = Math.max(0, Math.floor(transform.f + rect.y * transform.d) - margin);
    const width = Math.min(ctx.canvas.width - x, Math.ceil(rect.width * transform.a) + margin * 2);
    const height = Math.min(ctx.canvas.height - y, Math.ceil(rect.height * transform.d) + margin * 2);
    if (width <= 0 || height <= 0) return;
    ctx.save();
    ctx.resetTransform();
    ctx.filter = `blur(${blur}px) saturate(1.5)`;
    ctx.drawImage(ctx.canvas, x, y, width, height, x, y, width, height);
    ctx.restore();
  }
}
