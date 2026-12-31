import type { CommandEntry } from "../cli/command.js";
import type { Container } from "../ioc/container.js";
import { ServiceProvider } from "../ioc/service-provider.js";
import { createQueueCommands } from "./commands/index.js";
import { type IJobQueue, JOB_QUEUE } from "./contracts.js";
import { MemoryJobQueue } from "./memory-queue.js";

export interface QueueWorkerOptions {
  /** Start an in-process background worker during `boot()` (default: `false`). */
  enabled?: boolean;
  /** Milliseconds to wait between polls when the queue is empty (default: `1000`). */
  pollIntervalMs?: number;
  /** Optional error callback when `processNext()` throws. */
  onError?: (error: unknown) => void;
}

export interface QueueServiceOptions {
  /** Custom {@link IJobQueue} driver instance (defaults to {@link MemoryJobQueue}). */
  driver?: IJobQueue;
  /** Optional in-process background worker configuration. */
  worker?: QueueWorkerOptions;
}

function shouldStartWorker(options: QueueWorkerOptions | undefined): boolean {
  if (!options?.enabled) return false;
  if (typeof window !== "undefined") return false;
  if (typeof process !== "undefined") {
    if (process.env.VEPR_CLI === "1") return false;
    if (process.env.NEXT_PHASE === "phase-production-build") return false;
  }
  return true;
}

export class QueueServiceProvider extends ServiceProvider {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopping = false;
  private inFlight: Promise<void> | null = null;

  constructor(
    container: Container,
    private readonly options: QueueServiceOptions = {},
  ) {
    super(container);
  }

  override commands(): CommandEntry[] {
    return createQueueCommands();
  }

  override register(): void {
    if (this.options.driver) {
      this.container.register({
        token: JOB_QUEUE,
        useValue: this.options.driver,
        singleton: true,
      });
      return;
    }

    if (!this.container.has(JOB_QUEUE)) {
      this.container.register({
        token: JOB_QUEUE,
        useClass: MemoryJobQueue,
        singleton: true,
      });
    }
  }

  override async boot(): Promise<void> {
    if (!shouldStartWorker(this.options.worker)) {
      return;
    }

    if (!this.container.has(JOB_QUEUE)) {
      return;
    }

    this.stopping = false;
    const queue = await this.container.resolve(JOB_QUEUE);
    const pollIntervalMs = Math.max(
      10,
      this.options.worker?.pollIntervalMs ?? 1000,
    );

    const scheduleNext = (delayMs: number) => {
      if (this.stopping) return;
      this.timer = setTimeout(() => {
        this.timer = null;
        void tick();
      }, delayMs);
      this.timer.unref?.();
    };

    const tick = async () => {
      if (this.stopping) return;
      let worked = false;
      const run = (async () => {
        try {
          worked = await queue.processNext();
        } catch (error: unknown) {
          this.options.worker?.onError?.(error);
        }
      })();
      this.inFlight = run;
      try {
        await run;
      } finally {
        if (this.inFlight === run) {
          this.inFlight = null;
        }
      }

      if (!this.stopping) {
        scheduleNext(worked ? 0 : pollIntervalMs);
      }
    };

    scheduleNext(0);
  }

  override async shutdown(): Promise<void> {
    this.stopping = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.inFlight) {
      await this.inFlight;
    }
  }
}
