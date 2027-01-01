import { describe, expect, it } from "vitest";
import {
  generateSecret,
  generateTotp,
  provisioningUri,
  verifyTotp,
} from "../src/crypto/totp.js";
import { MfaPolicyEngine } from "../src/policy/policy-engine.js";
import { MfaPolicyRegistry } from "../src/policy/policy-registry.js";

describe("TOTP", () => {
  it("generates and verifies", () => {
    const secret = generateSecret();
    const code = generateTotp(secret, Math.floor(Date.now() / 1000 / 30));
    const res = verifyTotp(secret, code, { window: 1 });
    expect(res.valid).toBe(true);
  });
  it("rejects wrong code", () => {
    const secret = generateSecret();
    const res = verifyTotp(secret, "000000", { window: 0 });
    expect(res.valid).toBe(false);
  });
  it("replay protection via lastCounter", () => {
    const secret = generateSecret();
    const counter = Math.floor(Date.now() / 1000 / 30);
    const code = generateTotp(secret, counter);
    const first = verifyTotp(secret, code, {
      window: 0,
      lastCounter: counter - 1,
    });
    expect(first.valid).toBe(true);
    const second = verifyTotp(secret, code, {
      window: 0,
      lastCounter: first.counter,
    });
    expect(second.valid).toBe(false);
  });
  it("provisioning uri", () => {
    const secret = generateSecret();
    const uri = provisioningUri(secret, "user@example.com", "Vepr");
    expect(uri).toContain("otpauth://totp/");
  });
});

describe("Policy engine", () => {
  it("merges providers required OR", async () => {
    const reg = new MfaPolicyRegistry();
    reg.register({
      id: "a",
      resolve: async () => ({
        required: false,
        allowedMethods: ["totp"],
        verificationTtl: 300,
      }),
    });
    reg.register({
      id: "b",
      resolve: async () => ({
        required: true,
        allowedMethods: ["totp", "passkey"],
        verificationTtl: 120,
      }),
    });
    const engine = new MfaPolicyEngine(reg.list());
    const res = await engine.resolve({
      userId: "u",
      sessionId: "s",
      operation: "op",
      factors: [],
    });
    expect(res.required).toBe(true);
    expect(res.verificationTtl).toBe(120);
    expect(res.allowedMethods).toEqual(["totp"]);
  });
  it("fail-closed on provider error", async () => {
    const reg = new MfaPolicyRegistry();
    reg.register({
      id: "bad",
      resolve: async () => {
        throw new Error("boom");
      },
    });
    const engine = new MfaPolicyEngine(reg.list());
    const res = await engine.resolve({
      userId: "u",
      sessionId: "s",
      operation: "op",
      factors: [],
    });
    expect(res.required).toBe(true);
  });
});
