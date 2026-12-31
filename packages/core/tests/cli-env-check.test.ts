import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConsoleApplication } from "../src/cli/console-application.js";
import { BufferedOutput } from "../src/cli/output.js";
import { commands } from "../src/cli/registry.js";
import {
  Application,
  ConfigService,
  container,
  ServiceProvider,
} from "../src/index.js";

function resetRuntime(): void {
  const globals = globalThis as Record<string, unknown>;
  delete globals.__VEPR_BOOTSTRAPPED__;
  delete globals.__VEPR_BOOTSTRAPPING_PROMISE__;
  globals.__VEPR_ACTIVE_PROVIDERS__ = [];
  container.reset();
  commands.clear();
}

function runEnvCheck(
  root: string,
  argv: string[],
  application = Application.configure().create(),
): { code: Promise<number>; output: BufferedOutput } {
  const output = new BufferedOutput();
  return {
    output,
    code: new ConsoleApplication({
      root,
      argv,
      output,
      application,
      chdir: false,
    }).run(),
  };
}

let root: string;
const createdKeys: string[] = [];

beforeEach(() => {
  resetRuntime();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "vepr-env-check-"));
});

afterEach(() => {
  for (const key of createdKeys) {
    delete process.env[key];
  }
  createdKeys.length = 0;
  resetRuntime();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("env:check command", () => {
  it("passes when all keys from .env.example are present and non-empty", async () => {
    fs.writeFileSync(
      path.join(root, ".env.example"),
      "TEST_APP_KEY=secret\nTEST_DB_URL=sqlite://dev.db\n",
    );
    fs.writeFileSync(
      path.join(root, ".env"),
      "TEST_APP_KEY=super-secret-value\nTEST_DB_URL=sqlite://prod.db\n",
    );
    createdKeys.push("TEST_APP_KEY", "TEST_DB_URL");

    const { code, output } = runEnvCheck(root, ["env:check"]);
    expect(await code).toBe(0);
    const text = output.text();
    expect(text).toContain("TEST_APP_KEY");
    expect(text).toContain("OK");
    expect(text).not.toContain("super-secret-value");
  });

  it("fails when a variable from .env.example is missing", async () => {
    fs.writeFileSync(
      path.join(root, ".env.example"),
      "TEST_PRESENT=1\nTEST_MISSING=2\n",
    );
    fs.writeFileSync(path.join(root, ".env"), "TEST_PRESENT=hello\n");
    createdKeys.push("TEST_PRESENT");

    const { code, output } = runEnvCheck(root, ["env:check"]);
    expect(await code).toBe(1);
    const text = output.text();
    expect(text).toContain("TEST_MISSING");
    expect(text).toContain("MISSING");
  });

  it("warns on empty values by default and fails with --strict", async () => {
    fs.writeFileSync(path.join(root, ".env.example"), "TEST_EMPTY_VAR=val\n");
    fs.writeFileSync(path.join(root, ".env"), "TEST_EMPTY_VAR=\n");
    createdKeys.push("TEST_EMPTY_VAR");

    const normal = runEnvCheck(root, ["env:check"]);
    expect(await normal.code).toBe(0);
    expect(normal.output.text()).toContain("EMPTY");

    resetRuntime();
    const strict = runEnvCheck(root, ["env:check", "--strict"]);
    expect(await strict.code).toBe(1);
  });

  it("reports duplicate keys and invalid syntax lines", async () => {
    fs.writeFileSync(path.join(root, ".env.example"), "TEST_OK=1\n");
    fs.writeFileSync(
      path.join(root, ".env"),
      "TEST_OK=first\nTEST_OK=second\nNOT A VALID LINE\n",
    );
    createdKeys.push("TEST_OK");

    const { code, output } = runEnvCheck(root, ["env:check", "--strict"]);
    expect(await code).toBe(1);
    const text = output.text();
    expect(text).toContain('Duplicate key "TEST_OK"');
    expect(text).toContain("Invalid syntax");
  });

  it("validates process.env against envSchema in ConfigService", async () => {
    fs.writeFileSync(path.join(root, ".env"), "TEST_PORT=not-a-number\n");
    createdKeys.push("TEST_PORT");

    class EnvSchemaProvider extends ServiceProvider {
      override register(): void {}
      override async boot(): Promise<void> {
        const config = await this.container.resolve(ConfigService);
        config.set("envSchema", {
          safeParse: (input: Record<string, unknown>) => {
            const port = Number(input.TEST_PORT);
            if (!Number.isInteger(port) || port <= 0) {
              return {
                success: false,
                error: {
                  issues: [
                    {
                      path: ["TEST_PORT"],
                      message: "Expected a positive integer",
                    },
                  ],
                },
              };
            }
            return { success: true };
          },
        });
      }
    }

    const app = Application.configure().use(EnvSchemaProvider).create();

    const { code, output } = runEnvCheck(root, ["env:check"], app);
    expect(await code).toBe(1);
    expect(output.text()).toContain('Schema validation failed for "TEST_PORT"');
  });
});
