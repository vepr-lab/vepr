import { Command, type CommandInput } from "../../cli/command.js";
import type { Output } from "../../cli/output.js";
import { resolveQueue } from "./resolve-queue.js";

/**
 * `vepr queue:failed` - lists failed jobs recorded in the dead-letter queue.
 */
export class QueueFailedCommand extends Command {
  static signature = "queue:failed";
  static description = "List failed jobs in the dead-letter queue";

  async handle(_input: CommandInput, output: Output): Promise<number> {
    const queue = await resolveQueue(this.context.container, output);
    if (!queue) return 1;

    const spinner = output.spinner("Loading failed jobs...");
    let deadLetters: Awaited<ReturnType<typeof queue.getDeadLetters>>;
    try {
      deadLetters = await queue.getDeadLetters();
      spinner.stop();
    } catch (error: unknown) {
      spinner.fail(error instanceof Error ? error.message : String(error));
      return 1;
    }

    if (deadLetters.length === 0) {
      output.info("No failed jobs.");
      return 0;
    }

    output.table(
      ["ID", "Job", "Attempts", "Failed At", "Error"],
      deadLetters.map((entry) => [
        entry.job.id,
        entry.job.name,
        String(entry.job.attempts),
        new Date(entry.failedAt).toISOString(),
        entry.error,
      ]),
    );
    return 0;
  }
}
