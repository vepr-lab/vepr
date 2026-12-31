import type { CommandEntry } from "../../cli/command.js";
import { QueueClearCommand } from "./queue-clear.js";
import { QueueDrainCommand } from "./queue-drain.js";
import { QueueFailedCommand } from "./queue-failed.js";
import { QueueWorkCommand } from "./queue-work.js";

export {
  QueueClearCommand,
  QueueDrainCommand,
  QueueFailedCommand,
  QueueWorkCommand,
};

/**
 * Returns the console commands contributed by the queue subsystem.
 */
export function createQueueCommands(): CommandEntry[] {
  return [
    QueueWorkCommand,
    QueueDrainCommand,
    QueueFailedCommand,
    QueueClearCommand,
  ];
}
