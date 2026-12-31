import { Application, type IJobQueue, JOB_QUEUE } from "@vepr/core";
import { describe, expect, it } from "vitest";
import { type IRedisQueueClient, RedisJobQueue } from "../src/index.js";

function createMockRedisQueueClient(): IRedisQueueClient {
  const lists = new Map<string, string[]>();
  const zsets = new Map<string, Array<{ score: number; member: string }>>();

  return {
    async lpush(key, ...values) {
      const list = lists.get(key) ?? [];
      list.unshift(...values);
      lists.set(key, list);
      return list.length;
    },
    async rpush(key, ...values) {
      const list = lists.get(key) ?? [];
      list.push(...values);
      lists.set(key, list);
      return list.length;
    },
    async rpop(key) {
      const list = lists.get(key) ?? [];
      const item = list.pop() ?? null;
      lists.set(key, list);
      return item;
    },
    async lrange(key, start, stop) {
      const list = lists.get(key) ?? [];
      const end = stop === -1 ? list.length : stop + 1;
      return list.slice(start, end);
    },
    async zadd(key, score, member) {
      const set = zsets.get(key) ?? [];
      const filtered = set.filter((entry) => entry.member !== member);
      filtered.push({ score, member });
      zsets.set(key, filtered);
      return 1;
    },
    async zrangebyscore(key, min, max) {
      const set = zsets.get(key) ?? [];
      const minNum = Number(min);
      const maxNum = Number(max);
      return set
        .filter((e) => e.score >= minNum && e.score <= maxNum)
        .sort((a, b) => a.score - b.score)
        .map((e) => e.member);
    },
    async zrem(key, ...members) {
      const set = zsets.get(key) ?? [];
      const before = set.length;
      const next = set.filter((e) => !members.includes(e.member));
      zsets.set(key, next);
      return before - next.length;
    },
    async del(...keys) {
      let deleted = 0;
      for (const k of keys) {
        if (lists.delete(k)) deleted += 1;
        if (zsets.delete(k)) deleted += 1;
      }
      return deleted;
    },
  };
}

describe("RedisJobQueue", () => {
  it("enqueues, retries, and records dead letters in Redis", async () => {
    const client = createMockRedisQueueClient();
    const queue = new RedisJobQueue(client, { prefix: "test:q:" });

    const okJobs: string[] = [];
    queue.registerHandler<{ id: string }>("ok", async ({ id }) => {
      okJobs.push(id);
    });

    let failAttempts = 0;
    queue.registerHandler("always-fail", async () => {
      failAttempts += 1;
      throw new Error("boom");
    });

    await queue.enqueue("ok", { id: "a" });
    await queue.enqueue("always-fail", {}, { maxRetries: 1, backoffMs: 0 });

    const processed = await queue.drain();
    expect(processed).toBe(3);
    expect(okJobs).toEqual(["a"]);
    expect(failAttempts).toBe(2);

    const dead = await queue.getDeadLettersAsync();
    expect(dead.length).toBe(1);
    expect(dead[0]?.error).toBe("boom");

    await queue.clearAsync();
    expect(await queue.getDeadLettersAsync()).toEqual([]);
  });

  it("defers delayed jobs until their scheduled timestamp", async () => {
    const client = createMockRedisQueueClient();
    const queue = new RedisJobQueue(client);
    queue.registerHandler("later", () => {});

    await queue.enqueue("later", {}, { delayMs: 500 });
    expect(await queue.processNext()).toBe(false);
  });

  it("registers RedisJobQueue via ApplicationBuilder.withRedisQueue()", async () => {
    const client = createMockRedisQueueClient();
    const app = Application.configure()
      .isolated()
      .withRedisQueue({ client, prefix: "app:q:" })
      .create();
    await app.bootstrap();

    const queue = await app.container.resolve<IJobQueue>(JOB_QUEUE);
    expect(queue).toBeInstanceOf(RedisJobQueue);
    await app.shutdown();
  });
});
