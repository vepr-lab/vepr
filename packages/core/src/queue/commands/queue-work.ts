import { Command, type CommandInput } from "../../cli/command.js";
import type { Output } from "../../cli/output.js";
import { resolveQueue } from "./resolve-queue.js";

function parseNonNegativeInt(
  raw: string | boolean | undefined,
  fallback: number,
): number | null {
  if (raw === undefined || raw === false || raw === true) {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

/**
 * `vepr queue:work` - processes jobs from the configured {@link IJobQueue}.
 */
export class QueueWorkCommand extends Command {
  static signature =
    "queue:work {--once : Process a single available job and exit} {--sleep=1000 : Milliseconds to wait when the queue is empty} {--max-jobs=0 : Maximum number of jobs to process before stopping (0 = unlimited)}";
  static description = "Process jobs from the queue";

  async handle(input: CommandInput, output: Output): Promise<number> {
    const queue = await resolveQueue(this.context.container, output);
    if (!queue) return 1;

    const once = input.option("once") === true;
    const sleepMs = parseNonNegativeInt(input.option("sleep"), 1000);
    const maxJobs = parseNonNegativeInt(input.option("max-jobs"), 0);

    if (sleepMs === null) {
      output.error("Invalid --sleep value. Expected a non-negative integer.");
      return 1;
    }
    if (maxJobs === null) {
      output.error(
        "Invalid --max-jobs value. Expected a non-negative integer.",
      );
      return 1;
    }

    if (once) {
      try {
        const worked = await queue.processNext();
        if (worked) {
          output.success("Processed 1 job.");
        } else {
          output.info("No pending jobs.");
        }
        return 0;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        output.error(message);
        return 1;
      }
    }

    let stopping = false;
    let wakeUp: (() => void) | null = null;
    const onSignal = () => {
      stopping = true;
      wakeUp?.();
    };

    process.on("SIGINT", onSignal);
    process.on("SIGTERM", onSignal);

    let processed = 0;
    try {
      while (!stopping) {
        let worked = false;
        try {
          worked = await queue.processNext();
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          output.error(message);
        }

        if (worked) {
          processed += 1;
          if (maxJobs > 0 && processed >= maxJobs) {
            break;
          }
          continue;
        }

        if (sleepMs === 0) {
          break;
        }

        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            wakeUp = null;
            resolve();
          }, sleepMs);
          wakeUp = () => {
            clearTimeout(timer);
            wakeUp = null;
            resolve();
          };
        });
      }
    } finally {
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
    }

    output.info(`Worker stopped. Processed ${processed} job(s).`);
    return 0;
  }
}
