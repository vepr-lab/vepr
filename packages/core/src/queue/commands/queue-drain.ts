import { Command, type CommandInput } from "../../cli/command.js";
import type { Output } from "../../cli/output.js";
import { resolveQueue } from "./resolve-queue.js";

/**
 * `vepr queue:drain` - processes all currently eligible jobs and exits.
 */
export class QueueDrainCommand extends Command {
  static signature = "queue:drain";
  static description =
    "Process all currently available jobs in the queue and exit";

  async handle(_input: CommandInput, output: Output): Promise<number> {
    const queue = await resolveQueue(this.context.container, output);
    if (!queue) return 1;

    const spinner = output.spinner("Draining queue...");
    try {
      const processed = await queue.drain();
      if (processed > 0) {
        spinner.succeed(`Processed ${processed} job(s).`);
      } else {
        spinner.stop();
        output.info("Processed 0 job(s).");
      }
      return 0;
    } catch (error: unknown) {
      spinner.fail(error instanceof Error ? error.message : String(error));
      return 1;
    }
  }
}
