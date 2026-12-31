import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConsoleApplication } from "../src/cli/console-application.js";
import {
  CommandInput,
  matchArgs,
  parseSignature,
  QueueDrainCommand,
} from "../src/cli/index.js";
import { BufferedOutput } from "../src/cli/output.js";
import { commands } from "../src/cli/registry.js";
import {
  Application,
  Container,
  container,
  MemoryJobQueue,
} from "../src/index.js";

function resetRuntime(): void {
  const globals = globalThis as Record<string, unknown>;
  delete globals.__VEPR_BOOTSTRAPPED__;
  delete globals.__VEPR_BOOTSTRAPPING_PROMISE__;
  globals.__VEPR_ACTIVE_PROVIDERS__ = [];
  container.reset();
  commands.clear();
}

function runWithApp(
  application: Application,
  argv: string[],
  answers: string[] = [],
): { code: Promise<number>; output: BufferedOutput } {
  const output = new BufferedOutput();
  for (const answer of answers) {
    output.queueAnswer(answer);
  }
  return {
    output,
    code: new ConsoleApplication({
      root: process.cwd(),
      argv,
      output,
      application,
      chdir: false,
    }).run(),
  };
}

describe("Queue CLI commands", () => {
  beforeEach(() => {
    resetRuntime();
  });

  afterEach(() => {
    resetRuntime();
  });

  it("registers queue commands out-of-the-box via KernelServiceProvider", async () => {
    const app = Application.configure().create();
    const { code, output } = runWithApp(app, ["list"]);

    expect(await code).toBe(0);
    const text = output.lines.join("\n");
    expect(text).toContain("queue:work");
    expect(text).toContain("queue:drain");
    expect(text).toContain("queue:failed");
    expect(text).toContain("queue:clear");
  });

  it("registers queue commands automatically when QueueServiceProvider is enabled", async () => {
    const app = Application.configure().withQueue().create();
    const { code, output } = runWithApp(app, ["list"]);

    expect(await code).toBe(0);
    const text = output.lines.join("\n");
    expect(text).toContain("queue:work");
    expect(text).toContain("queue:drain");
    expect(text).toContain("queue:failed");
    expect(text).toContain("queue:clear");
  });

  it("processes a single job with queue:work --once", async () => {
    const queue = new MemoryJobQueue();
    const handled: string[] = [];
    queue.registerHandler<{ email: string }>("send-welcome", (payload) => {
      handled.push(payload.email);
    });
    await queue.enqueue("send-welcome", { email: "ada@example.com" });
    await queue.enqueue("send-welcome", { email: "grace@example.com" });

    const first = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:work", "--once"],
    );
    expect(await first.code).toBe(0);
    expect(handled).toEqual(["ada@example.com"]);
    expect(first.output.lines.join("\n")).toContain("Processed 1 job.");

    resetRuntime();
    const second = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:work", "--once"],
    );
    expect(await second.code).toBe(0);
    expect(handled).toEqual(["ada@example.com", "grace@example.com"]);

    resetRuntime();
    const empty = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:work", "--once"],
    );
    expect(await empty.code).toBe(0);
    expect(empty.output.lines.join("\n")).toContain("No pending jobs.");
  });

  it("stops after --max-jobs in queue:work", async () => {
    const queue = new MemoryJobQueue();
    const handled: number[] = [];
    queue.registerHandler<number>("num", (n) => {
      handled.push(n);
    });
    await queue.enqueue("num", 1);
    await queue.enqueue("num", 2);
    await queue.enqueue("num", 3);

    const app = Application.configure().withQueue({ driver: queue }).create();
    const { code, output } = runWithApp(app, [
      "queue:work",
      "--max-jobs=2",
      "--sleep=0",
    ]);
    expect(await code).toBe(0);
    expect(handled).toEqual([1, 2]);
    expect(output.lines.join("\n")).toContain("Processed 2 job(s).");
  });

  it("drains all pending jobs with queue:drain", async () => {
    const queue = new MemoryJobQueue();
    let count = 0;
    queue.registerHandler("ping", () => {
      count += 1;
    });
    await queue.enqueue("ping", {});
    await queue.enqueue("ping", {});

    const app = Application.configure().withQueue({ driver: queue }).create();
    const { code, output } = runWithApp(app, ["queue:drain"]);
    expect(await code).toBe(0);
    expect(count).toBe(2);
    expect(output.lines.join("\n")).toContain("Processed 2 job(s).");
  });

  it("lists dead-letter jobs with queue:failed", async () => {
    const queue = new MemoryJobQueue();
    const empty = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:failed"],
    );
    expect(await empty.code).toBe(0);
    expect(empty.output.lines.join("\n")).toContain("No failed jobs.");

    queue.registerHandler("boom", () => {
      throw new Error("kaboom");
    });
    await queue.enqueue("boom", {});
    await queue.drain();

    resetRuntime();
    const failed = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:failed"],
    );
    expect(await failed.code).toBe(0);
    const text = failed.output.lines.join("\n");
    expect(text).toContain("boom");
    expect(text).toContain("kaboom");
  });

  it("clears the queue with queue:clear confirmation and --force", async () => {
    const queue = new MemoryJobQueue();
    queue.registerHandler("boom", () => {
      throw new Error("fail");
    });
    await queue.enqueue("boom", {});
    await queue.drain();
    expect(queue.getDeadLetters()).toHaveLength(1);

    const cancelled = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:clear"],
      ["n"],
    );
    expect(await cancelled.code).toBe(1);
    expect(queue.getDeadLetters()).toHaveLength(1);

    resetRuntime();
    const forced = runWithApp(
      Application.configure().withQueue({ driver: queue }).create(),
      ["queue:clear", "--force"],
    );
    expect(await forced.code).toBe(0);
    expect(queue.getDeadLetters()).toHaveLength(0);
    expect(forced.output.lines.join("\n")).toContain("Queue cleared.");
  });

  it("fails with exit code 1 when JOB_QUEUE is not registered", async () => {
    const emptyContainer = new Container();
    const output = new BufferedOutput();
    const app = Application.configure().create();
    const command = new QueueDrainCommand({
      root: process.cwd(),
      env: "test",
      application: app,
      container: emptyContainer,
      registry: commands,
      flags: { force: false },
    });

    const sig = parseSignature(QueueDrainCommand.signature);
    const input = new CommandInput(matchArgs(sig, []));
    const code = await command.handle(input, output);

    expect(code).toBe(1);
    expect(output.lines.join("\n")).toContain("Job queue is not configured");
  });
});
