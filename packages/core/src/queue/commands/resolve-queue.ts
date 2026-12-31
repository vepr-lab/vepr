import type { Output } from "../../cli/output.js";
import type { Container } from "../../ioc/container.js";
import { type IJobQueue, JOB_QUEUE } from "../contracts.js";

/**
 * Resolves the registered {@link IJobQueue} from the container or prints a
 * helpful configuration error and returns `null`.
 */
export async function resolveQueue(
  container: Container,
  output: Output,
): Promise<IJobQueue | null> {
  if (!container.has(JOB_QUEUE)) {
    output.error(
      "Job queue is not configured. Register QueueServiceProvider (or call .withQueue()) first.",
    );
    return null;
  }
  return container.resolve(JOB_QUEUE);
}
