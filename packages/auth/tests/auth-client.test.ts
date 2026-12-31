import { describe, expect, it, vi } from "vitest";
import { isValidEmail } from "../src/policies.js";
import { handleAuthMe } from "../src/sessions/session.facade.js";

describe("Domain Validation Helpers", () => {
  it("isValidEmail validates format and length", () => {
    expect(isValidEmail("valid@example.com")).toBe(true);
    expect(isValidEmail("invalid-email")).toBe(false);
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail(`${"a".repeat(260)}@example.com`)).toBe(false);
  });
});

import { bindAuthContext } from "../src/extensibility/context.js";

describe("handleAuthMe Route Handler Helper", () => {
  it("returns 200 with session when session is active", async () => {
    bindAuthContext({
      user: {} as any,
      session: {
        getCurrentSession: vi.fn(async () => ({
          session: { id: "s1", userId: "u1", expiresAt: new Date() } as any,
          user: { id: "u1", email: "test@vepr.eu" } as any,
        })),
      } as any,
      passwordReset: {} as any,
      emailVerification: {} as any,
      auth: {} as any,
    });

    const response = await handleAuthMe();
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.session.id).toBe("s1");
    expect(data.user.email).toBe("test@vepr.eu");
  });

  it("returns 401 when no session is active", async () => {
    bindAuthContext({
      user: {} as any,
      session: {
        getCurrentSession: vi.fn(async () => ({
          session: null,
          user: null,
        })),
      } as any,
      passwordReset: {} as any,
      emailVerification: {} as any,
      auth: {} as any,
    });

    const response = await handleAuthMe();
    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.session).toBeNull();
    expect(data.user).toBeNull();
  });
});
