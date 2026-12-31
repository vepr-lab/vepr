import { Command, type CommandInput } from "../../cli/command.js";
import type { Output } from "../../cli/output.js";
import { resolveQueue } from "./resolve-queue.js";

/**
 * `vepr queue:clear` - removes all pending and dead-letter jobs from the queue.
 */
export class QueueClearCommand extends Command {
  static signature = "queue:clear {--force : Skip confirmation prompt}";
  static description = "Clear all pending and failed jobs from the queue";

  async handle(input: CommandInput, output: Output): Promise<number> {
    const queue = await resolveQueue(this.context.container, output);
    if (!queue) return 1;

    const force = this.context.flags.force || input.option("force") === true;
    if (!force) {
      const confirmed = await output.confirm(
        "Clear all pending and failed jobs?",
        { default: false },
      );
      if (!confirmed) {
        output.warn("Operation cancelled.");
        return 1;
      }
    }

    const spinner = output.spinner("Clearing queue...");
    try {
      await queue.clear();
      spinner.succeed("Queue cleared.");
      return 0;
    } catch (error: unknown) {
      spinner.fail(error instanceof Error ? error.message : String(error));
      return 1;
    }
  }
}
