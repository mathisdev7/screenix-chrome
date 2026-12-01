import interUrl from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";

const FONT_FAMILY = "Screenix Inter";

function fontSet(): FontFaceSet {
  return typeof document === "undefined" ? (self as unknown as { fonts: FontFaceSet }).fonts : document.fonts;
}

let fontPromise: Promise<void> | null = null;

export function loadRenderFont(): Promise<void> {
  fontPromise ??= new FontFace(FONT_FAMILY, `url(${interUrl})`, { weight: "100 900" })
    .load()
    .then((font) => void fontSet().add(font))
    .catch(() => undefined);
  return fontPromise;
}

export function renderFont(weight: number, size: number): string {
  return `${weight} ${size}px "${FONT_FAMILY}", "Inter Variable", Inter, system-ui, sans-serif`;
}
