import { createHash, randomBytes } from "node:crypto";

export function generateRecoveryCodes(count = 10, length = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const buf = randomBytes(length);
    // format as groups
    const raw = buf.toString("hex").toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}

export function hashCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export function verifyCode(code: string, hash: string): boolean {
  return hashCode(code) === hash;
}
