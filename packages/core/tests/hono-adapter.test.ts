import { beforeEach, describe, expect, it } from "vitest";
import {
  HonoCookieStore,
  HonoRedirectError,
  HonoRequestContext,
  HonoTransportServiceProvider,
  veprHonoMiddleware,
} from "../src/adapters/hono/index.js";
import {
  Application,
  COOKIE_STORE,
  container,
  isControlFlowError,
  REQUEST_CONTEXT,
} from "../src/index.js";

function createMockHonoContext(headers: Record<string, string> = {}) {
  const responseHeaders: Array<{
    name: string;
    value: string;
    append?: boolean;
  }> = [];
  return {
    responseHeaders,
    req: {
      header(name: string): string | undefined {
        const key = Object.keys(headers).find(
          (k) => k.toLowerCase() === name.toLowerCase(),
        );
        return key ? headers[key] : undefined;
      },
    },
    header(name: string, value: string, options?: { append?: boolean }) {
      responseHeaders.push({ name, value, append: options?.append });
    },
    redirect(location: string, status = 302): Response {
      return new Response(null, {
        status,
        headers: { Location: location },
      });
    },
  };
}

describe("@vepr/core/hono", () => {
  beforeEach(() => {
    container.clear();
  });

  it("binds HonoCookieStore and HonoRequestContext via HonoTransportServiceProvider", async () => {
    const application = Application.configure()
      .isolated()
      .use(HonoTransportServiceProvider)
      .create();

    await application.bootstrap();

    const cookieStore = await application.container.resolve(COOKIE_STORE);
    const requestContext = await application.container.resolve(REQUEST_CONTEXT);

    expect(cookieStore).toBeInstanceOf(HonoCookieStore);
    expect(requestContext).toBeInstanceOf(HonoRequestContext);
  });

  it("reads/writes cookies and reads headers inside veprHonoMiddleware", async () => {
    const application = Application.configure()
      .isolated()
      .use(HonoTransportServiceProvider)
      .create();
    await application.bootstrap();

    const cookieStore = await application.container.resolve(COOKIE_STORE);
    const requestContext = await application.container.resolve(REQUEST_CONTEXT);

    const ctx = createMockHonoContext({
      cookie: "session=abc123; theme=dark",
      "x-forwarded-for": "203.0.113.10",
    });

    let bootstrapped = false;
    const middleware = veprHonoMiddleware({
      bootstrap: async () => {
        bootstrapped = true;
      },
    });

    await middleware(ctx, async () => {
      expect(await cookieStore.get("session")).toBe("abc123");
      expect(await cookieStore.get("theme")).toBe("dark");
      expect(await requestContext.getHeader("X-Forwarded-For")).toBe(
        "203.0.113.10",
      );

      await cookieStore.set("token", "xyz", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      });
      await cookieStore.delete("session");
    });

    expect(bootstrapped).toBe(true);
    expect(ctx.responseHeaders).toEqual([
      {
        name: "Set-Cookie",
        value: "token=xyz; Path=/; HttpOnly; SameSite=Lax",
        append: true,
      },
      {
        name: "Set-Cookie",
        value:
          "session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
        append: true,
      },
    ]);
  });

  it("converts HonoRequestContext.redirect into a redirect Response in middleware", async () => {
    const ctx = createMockHonoContext();
    const requestContext = new HonoRequestContext();

    const err = new HonoRedirectError("/login", 302);
    expect(isControlFlowError(err)).toBe(true);

    const middleware = veprHonoMiddleware();
    const response = await middleware(ctx, async () => {
      requestContext.redirect("/login");
    });

    expect(response).toBeInstanceOf(Response);
    expect(response?.status).toBe(302);
    expect(response?.headers.get("Location")).toBe("/login");
  });
});
