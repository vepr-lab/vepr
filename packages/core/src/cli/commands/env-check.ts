import fs from "node:fs";
import path from "node:path";
import { ConfigService } from "../../config/index.js";
import { Command, type CommandInput } from "../command.js";
import { envFileNames, inspectEnvFile } from "../env.js";
import type { Output } from "../output.js";

interface ZodIssueLike {
  path: Array<string | number>;
  message: string;
}

interface EnvSchemaLike {
  safeParse(input: unknown): {
    success: boolean;
    error?: { issues?: ZodIssueLike[] };
  };
}

function isEnvSchema(value: unknown): value is EnvSchemaLike {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Partial<EnvSchemaLike>).safeParse === "function"
  );
}

/**
 * `vepr env:check` - validates `.env` files, compares against `.env.example`,
 * and runs an optional Zod `envSchema` from `ConfigService`.
 */
export class EnvCheckCommand extends Command {
  static signature =
    "env:check {--example=.env.example : Reference .env file to compare against} {--strict : Fail on empty values, duplicate keys, or syntax warnings}";
  static description = "Validate environment variables and .env files";

  async handle(input: CommandInput, output: Output): Promise<number> {
    const strict = input.option("strict") === true;
    const exampleArg = input.option("example");
    const exampleOpt =
      typeof exampleArg === "string" && exampleArg.trim()
        ? exampleArg.trim()
        : ".env.example";
    const exampleExplicit = input.hasOption("example");

    let errors = 0;
    let warnings = 0;

    const candidateNames = envFileNames(this.context.env);
    const loadedFiles: string[] = [];
    const fileValues: Record<string, string> = {};

    for (const name of candidateNames) {
      const filePath = path.join(this.context.root, name);
      if (!fs.existsSync(filePath)) continue;

      loadedFiles.push(name);
      const inspected = inspectEnvFile(fs.readFileSync(filePath, "utf-8"));

      for (const bad of inspected.invalidLines) {
        const message = `${name}:${bad.line}: Invalid syntax ("${bad.text}").`;
        if (strict) {
          output.error(message);
          errors += 1;
        } else {
          output.warn(message);
          warnings += 1;
        }
      }

      for (const dup of inspected.duplicateKeys) {
        const message = `${name}: Duplicate key "${dup}".`;
        if (strict) {
          output.error(message);
          errors += 1;
        } else {
          output.warn(message);
          warnings += 1;
        }
      }

      for (const [key, value] of Object.entries(inspected.variables)) {
        if (!(key in fileValues)) {
          fileValues[key] = value;
        }
      }
    }

    const examplePath = path.isAbsolute(exampleOpt)
      ? exampleOpt
      : path.join(this.context.root, exampleOpt);

    const rows: string[][] = [];

    if (fs.existsSync(examplePath)) {
      const exampleVars = inspectEnvFile(
        fs.readFileSync(examplePath, "utf-8"),
      ).variables;

      for (const key of Object.keys(exampleVars)) {
        const resolved = process.env[key] ?? fileValues[key];
        if (resolved === undefined) {
          rows.push([key, "MISSING"]);
          errors += 1;
        } else if (resolved.trim() === "") {
          rows.push([key, "EMPTY"]);
          if (strict) {
            errors += 1;
          } else {
            warnings += 1;
          }
        } else {
          rows.push([key, "OK"]);
        }
      }

      if (rows.length > 0) {
        output.table(["Variable", "Status"], rows);
      } else {
        output.info(`No variables declared in ${exampleOpt}.`);
      }
    } else if (exampleExplicit) {
      output.error(`Reference file "${exampleOpt}" was not found.`);
      return 1;
    } else {
      output.info(`No ${exampleOpt} found; skipping reference comparison.`);
    }

    if (this.context.container.has(ConfigService)) {
      const config = await this.context.container.resolve(ConfigService);
      const schema = config.get<unknown>("envSchema");
      if (isEnvSchema(schema)) {
        const mergedEnv: Record<string, string | undefined> = {
          ...fileValues,
          ...process.env,
        };
        const result = schema.safeParse(mergedEnv);
        if (!result.success) {
          for (const issue of result.error?.issues ?? []) {
            const key = issue.path.length > 0 ? issue.path.join(".") : "env";
            output.error(
              `Schema validation failed for "${key}": ${issue.message}`,
            );
            errors += 1;
          }
        }
      }
    }

    if (loadedFiles.length > 0) {
      output.info(`Checked env file(s): ${loadedFiles.join(", ")}.`);
    }

    if (errors > 0) {
      output.error(
        `Environment check failed with ${errors} error(s)${warnings > 0 ? ` and ${warnings} warning(s)` : ""}.`,
      );
      return 1;
    }

    if (warnings > 0) {
      output.warn(`Environment check passed with ${warnings} warning(s).`);
      return 0;
    }

    output.success("Environment variables look good.");
    return 0;
  }
}
