import { LICENSE_PUBLIC_KEY_SPKI } from "./licensePublicKey";

const INSTALL_ID_KEY = "installId";
const TOKEN_ISSUER = "api.screenix.app";
const TOKEN_AUDIENCE = "screenix-chrome";

export type ScreenixTokenType = "chrome-license" | "chrome-trial";

export interface ScreenixTokenClaims {
  sub: string;
  email: string;
  exp: number;
}

interface RawClaims {
  iss?: string;
  aud?: string | string[];
  type?: string;
  sub?: string;
  email?: string;
  installId?: string;
  exp?: number;
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

let publicKeyPromise: Promise<CryptoKey> | null = null;

function publicKey(): Promise<CryptoKey> {
  publicKeyPromise ??= crypto.subtle.importKey(
    "spki",
    Uint8Array.from(atob(LICENSE_PUBLIC_KEY_SPKI), (char) => char.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return publicKeyPromise;
}

export async function installId(): Promise<string> {
  const stored = await chrome.storage.local.get(INSTALL_ID_KEY);
  const existing = stored[INSTALL_ID_KEY] as string | undefined;
  if (existing) return existing;
  const created = crypto.randomUUID();
  await chrome.storage.local.set({ [INSTALL_ID_KEY]: created });
  return created;
}

export async function verifiedClaims(token: string, type: ScreenixTokenType): Promise<ScreenixTokenClaims | null> {
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature) return null;
  const signed = new TextEncoder().encode(`${header}.${payload}`);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", await publicKey(), base64UrlToBytes(signature), signed);
  if (!valid) return null;

  const claims = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as RawClaims;
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== TOKEN_ISSUER || !audiences.includes(TOKEN_AUDIENCE) || claims.type !== type) return null;
  if (!claims.sub || !claims.email || !claims.exp || claims.installId !== (await installId())) return null;
  return { sub: claims.sub, email: claims.email, exp: claims.exp };
}
