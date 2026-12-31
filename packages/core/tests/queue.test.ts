import { describe, expect, it } from "vitest";
import {
  Application,
  type IJobQueue,
  JOB_QUEUE,
  MemoryJobQueue,
} from "../src/index.js";

describe("MemoryJobQueue", () => {
  it("enqueues and drains jobs in order", async () => {
    const queue = new MemoryJobQueue();
    const processed: string[] = [];

    queue.registerHandler<{ id: string }>("send-email", async (payload) => {
      processed.push(payload.id);
    });

    await queue.enqueue("send-email", { id: "1" });
    await queue.enqueue("send-email", { id: "2" });

    const count = await queue.drain();
    expect(count).toBe(2);
    expect(processed).toEqual(["1", "2"]);
  });

  it("retries failed jobs up to maxRetries and moves exhausted jobs to dead letters", async () => {
    const queue = new MemoryJobQueue();
    let attempts = 0;

    queue.registerHandler("flaky", async () => {
      attempts += 1;
      throw new Error("temporary failure");
    });

    await queue.enqueue("flaky", { n: 1 }, { maxRetries: 2, backoffMs: 0 });
    const count = await queue.drain();

    expect(count).toBe(3);
    expect(attempts).toBe(3);
    const dead = queue.getDeadLetters();
    expect(dead.length).toBe(1);
    expect(dead[0]?.error).toBe("temporary failure");
  });

  it("respects delayMs before making a job eligible", async () => {
    const queue = new MemoryJobQueue();
    queue.registerHandler("delayed", () => {});

    await queue.enqueue("delayed", {}, { delayMs: 50 });
    expect(await queue.processNext()).toBe(false);
    expect(queue.pendingCount()).toBe(1);
  });
});

describe("QueueServiceProvider and ApplicationBuilder.withQueue()", () => {
  it("registers MemoryJobQueue out-of-the-box via KernelServiceProvider", async () => {
    const app = Application.configure().isolated().create();
    await app.bootstrap();

    const queue = await app.container.resolve<IJobQueue>(JOB_QUEUE);
    expect(queue).toBeInstanceOf(MemoryJobQueue);
    await app.shutdown();
  });

  it("registers a custom driver when passed to withQueue({ driver })", async () => {
    const customQueue = new MemoryJobQueue();
    const app = Application.configure()
      .isolated()
      .withQueue({ driver: customQueue })
      .create();
    await app.bootstrap();

    const queue = await app.container.resolve<IJobQueue>(JOB_QUEUE);
    expect(queue).toBe(customQueue);
    await app.shutdown();
  });

  it("processes jobs automatically in the background when worker.enabled is true", async () => {
    const app = Application.configure()
      .isolated()
      .withQueue({ worker: { enabled: true, pollIntervalMs: 10 } })
      .create();
    await app.bootstrap();

    const queue = await app.container.resolve<IJobQueue>(JOB_QUEUE);
    const processed: string[] = [];

    queue.registerHandler<{ id: string }>("auto-job", (payload) => {
      processed.push(payload.id);
    });
    await queue.enqueue("auto-job", { id: "a" });
    await queue.enqueue("auto-job", { id: "b" });

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(processed).toEqual(["a", "b"]);

    await app.shutdown();
  });

  it("skips starting the background worker when VEPR_CLI=1", async () => {
    const prev = process.env.VEPR_CLI;
    process.env.VEPR_CLI = "1";
    try {
      const app = Application.configure()
        .isolated()
        .withQueue({ worker: { enabled: true, pollIntervalMs: 10 } })
        .create();
      await app.bootstrap();

      const queue = await app.container.resolve<IJobQueue>(JOB_QUEUE);
      const processed: string[] = [];
      queue.registerHandler<string>("cli-skip", (v) => {
        processed.push(v);
      });
      await queue.enqueue("cli-skip", "x");

      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(processed).toEqual([]);

      await app.shutdown();
    } finally {
      if (prev === undefined) {
        delete process.env.VEPR_CLI;
      } else {
        process.env.VEPR_CLI = prev;
      }
    }
  });
});
