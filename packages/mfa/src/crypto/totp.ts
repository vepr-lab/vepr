import { createHmac, randomBytes } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(str: string): Buffer {
  const s = str.replace(/=+$/, "").toUpperCase().replace(/\s/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(s[i]);
    if (idx < 0) throw new Error("invalid base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export interface TotpOptions {
  period?: number;
  digits?: number;
  algorithm?: "SHA1" | "SHA256" | "SHA512";
}

export function generateSecret(bytes = 20): string {
  return base32Encode(randomBytes(bytes));
}

export function totpCounter(now: number, period: number): number {
  return Math.floor(now / 1000 / period);
}

export function generateTotp(
  secretBase32: string,
  counter: number,
  opts: TotpOptions = {},
): string {
  const digits = opts.digits ?? 6;
  const algo = opts.algorithm ?? "SHA1";
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  // counter as 64-bit big-endian
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    buf[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const hmacAlgo =
    algo === "SHA1" ? "sha1" : algo === "SHA256" ? "sha256" : "sha512";
  const hmac = createHmac(hmacAlgo, key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = code % 10 ** digits;
  return otp.toString().padStart(digits, "0");
}

export function verifyTotp(
  secretBase32: string,
  code: string,
  opts: TotpOptions & { window?: number; lastCounter?: number } = {},
): { valid: boolean; counter?: number } {
  const period = opts.period ?? 30;
  const window = opts.window ?? 1;
  const now = Date.now();
  const current = totpCounter(now, period);
  for (let w = -window; w <= window; w++) {
    const c = current + w;
    if (opts.lastCounter !== undefined && c <= opts.lastCounter) continue;
    const expected = generateTotp(secretBase32, c, opts);
    if (expected === code) {
      return { valid: true, counter: c };
    }
  }
  return { valid: false };
}

export function provisioningUri(
  secret: string,
  account: string,
  issuer: string,
  opts: TotpOptions = {},
): string {
  const params = new URLSearchParams();
  params.set("secret", secret);
  params.set("issuer", issuer);
  if (opts.digits && opts.digits !== 6)
    params.set("digits", String(opts.digits));
  if (opts.period && opts.period !== 30)
    params.set("period", String(opts.period));
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?${params.toString()}`;
}
