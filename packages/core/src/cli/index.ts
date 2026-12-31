/**
 * `@vepr/core/cli` - the Vepr console.
 *
 * Node-only by design: this entry point reads the file system and loads the
 * project's TypeScript entry files, so it is intentionally kept out of the
 * root barrel that client components import.
 */
export * from "../queue/commands/index.js";
export * from "./command.js";
export * from "./commands/about.js";
export * from "./commands/builtins.js";
export * from "./commands/config-show.js";
export * from "./commands/env-check.js";
export * from "./commands/make-command.js";
export * from "./console-application.js";
export * from "./env.js";
export * from "./generator.js";
export * from "./help.js";
export * from "./output.js";
export * from "./project.js";
export * from "./registry.js";
export * from "./signature.js";
export * from "./version.js";
