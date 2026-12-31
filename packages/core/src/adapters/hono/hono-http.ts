import { AsyncLocalStorage } from "node:async_hooks";
import type {
  CookieOptions,
  ICookieStore,
  IHttpRequestContext,
} from "../../http/contracts.js";

/**
 * Minimal structural interface matching Hono's `Context` so `@vepr/core/hono`
 * works without requiring `hono` as a runtime dependency.
 */
export interface HonoContextLike {
  req: {
    header(name: string): string | undefined;
  };
  header(name: string, value: string, options?: { append?: boolean }): void;
  redirect(location: string, status?: number): Response;
}

/**
 * Control-flow error thrown by {@link HonoRequestContext.redirect} and handled
 * by {@link veprHonoMiddleware}.
 */
export class HonoRedirectError extends Error {
  public readonly digest = "VEPR_HONO_REDIRECT";

  constructor(
    public readonly url: string,
    public readonly status: number = 302,
  ) {
    super(`Redirect to ${url}`);
    this.name = "HonoRedirectError";
  }
}

const honoContextStorage = new AsyncLocalStorage<HonoContextLike>();

/** Returns the active Hono request context, if running inside {@link runWithHonoContext}. */
export function getHonoContext(): HonoContextLike | undefined {
  return honoContextStorage.getStore();
}

/** Runs `fn` with `c` bound as the active Hono request context. */
export function runWithHonoContext<T>(c: HonoContextLike, fn: () => T): T {
  return honoContextStorage.run(c, fn);
}

export interface VeprHonoMiddlewareOptions {
  /** Optional bootstrap callback invoked once per request inside the bound context. */
  bootstrap?: () => Promise<void>;
}

/**
 * Hono middleware that binds the request `Context` for `@vepr/core` ports
 * (`COOKIE_STORE`, `REQUEST_CONTEXT`) and converts {@link HonoRedirectError}
 * into `c.redirect(...)`.
 */
export function veprHonoMiddleware(
  options: VeprHonoMiddlewareOptions = {},
): (
  c: HonoContextLike,
  next: () => Promise<void>,
) => Promise<Response | undefined> {
  return async (c, next) => {
    try {
      return await runWithHonoContext(c, async () => {
        if (options.bootstrap) {
          await options.bootstrap();
        }
        await next();
        return undefined;
      });
    } catch (err) {
      if (err instanceof HonoRedirectError) {
        return c.redirect(err.url, err.status);
      }
      throw err;
    }
  };
}

function parseCookies(headerValue: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headerValue) return result;

  for (const part of headerValue.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const rawKey = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!rawKey) continue;
    try {
      result[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
    } catch {
      result[rawKey] = rawVal;
    }
  }
  return result;
}

function serializeCookie(
  name: string,
  value: string,
  options: CookieOptions = {},
): string {
  const segments = [`${encodeURIComponent(name)}=${encodeURIComponent(value)}`];
  segments.push(`Path=${options.path ?? "/"}`);
  if (options.expires) {
    segments.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options.httpOnly) {
    segments.push("HttpOnly");
  }
  if (options.secure) {
    segments.push("Secure");
  }
  if (options.sameSite) {
    const sameSite =
      options.sameSite.charAt(0).toUpperCase() + options.sameSite.slice(1);
    segments.push(`SameSite=${sameSite}`);
  }
  return segments.join("; ");
}

/**
 * Hono adapter for the {@link ICookieStore} port.
 */
export class HonoCookieStore implements ICookieStore {
  public async get(name: string): Promise<string | null> {
    const ctx = getHonoContext();
    if (!ctx) return null;
    const cookies = parseCookies(ctx.req.header("cookie"));
    return cookies[name] ?? null;
  }

  public async set(
    name: string,
    value: string,
    options?: CookieOptions,
  ): Promise<void> {
    const ctx = getHonoContext();
    if (!ctx) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[vepr:hono] Failed to set cookie: no active Hono context.",
        );
      }
      return;
    }
    ctx.header("Set-Cookie", serializeCookie(name, value, options), {
      append: true,
    });
  }

  public async delete(name: string): Promise<void> {
    const ctx = getHonoContext();
    if (!ctx) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[vepr:hono] Failed to delete cookie: no active Hono context.",
        );
      }
      return;
    }
    const serialized = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    ctx.header("Set-Cookie", serialized, { append: true });
  }
}

/**
 * Hono adapter for the {@link IHttpRequestContext} port.
 */
export class HonoRequestContext implements IHttpRequestContext {
  public async getHeader(name: string): Promise<string | null> {
    const ctx = getHonoContext();
    if (!ctx) return null;
    return ctx.req.header(name) ?? null;
  }

  public redirect(url: string): never {
    throw new HonoRedirectError(url);
  }
}
