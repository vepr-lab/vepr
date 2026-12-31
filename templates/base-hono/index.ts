import { CACHE_PROVIDER, app as resolveFromContainer } from "@vepr/core";
import { veprHonoMiddleware } from "@vepr/core/hono";
import { validateInput } from "@vepr/core/validation";
import { Hono } from "hono";
import { Item } from "./lib/models/Item";
import { bootstrap } from "./lib/vepr";

const app = new Hono();

app.use("*", veprHonoMiddleware({ bootstrap }));

app.get("/", (c) => {
  return c.json({
    name: "base-hono",
    framework: "Vepr + Hono",
    status: "ok",
  });
});

app.get("/health", async (c) => {
  const cache = await resolveFromContainer(CACHE_PROVIDER);
  const hits = (await cache.get<number>("demo:hits")) ?? 0;

  return c.json({ ok: true, hits });
});

app.get("/items", async (c) => {
  const items = await Item.query().orderBy("created_at", "desc").get();
  return c.json({ items });
});

app.post("/items", async (c) => {
  const body = await c.req.json().catch(() => null);
  const validated = await validateInput<{
    title: string;
    completed?: boolean;
  }>((input) => {
    if (
      !input ||
      typeof input !== "object" ||
      typeof (input as { title?: unknown }).title !== "string" ||
      !(input as { title: string }).title.trim()
    ) {
      return {
        success: false,
        issues: [{ path: "title", message: "Title is required" }],
      };
    }
    const data = input as { title: string; completed?: unknown };
    return {
      success: true,
      data: {
        title: data.title.trim(),
        completed: Boolean(data.completed),
      },
    };
  }, body);

  if (!validated.success) {
    return c.json({ error: validated.error.message }, 400);
  }

  const item = await Item.create({
    title: validated.data.title,
    completed: validated.data.completed ?? false,
  });

  return c.json({ item }, 201);
});

app.get("/cache-demo", async (c) => {
  const cache = await resolveFromContainer(CACHE_PROVIDER);
  const hits = ((await cache.get<number>("demo:hits")) ?? 0) + 1;
  await cache.set("demo:hits", hits, 60);
  return c.json({ hits });
});

export default app;
