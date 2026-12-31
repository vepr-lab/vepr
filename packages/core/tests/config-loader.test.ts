import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Container,
  clearVeprConfigCache,
  DEFAULT_CONFIG,
  getVeprConfig,
  VEPR_CONFIG,
  VeprConfigProvider,
} from "../src/server";

describe("ConfigLoader & VeprConfigProvider", () => {
  let tmpDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vepr-config-test-"));
    process.chdir(tmpDir);
    clearVeprConfigCache();
  });

  afterEach(() => {
    process.chdir(originalCwd);
    clearVeprConfigCache();
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("returns default config when no vepr.config file exists", async () => {
    const config = await getVeprConfig();
    expect(config).toEqual(DEFAULT_CONFIG);
  });

  it("loads vepr.config.ts using jiti and merges with defaults", async () => {
    const configContent = `
      export default {
        privatePath: "/custom-admin",
        debug: true,
        intl: {
          default: "pl",
          locales: ["pl", "en"],
        },
      };
    `;
    fs.writeFileSync(path.join(tmpDir, "vepr.config.ts"), configContent);

    const config = await getVeprConfig();
    expect(config.privatePath).toBe("/custom-admin");
    expect(config.debug).toBe(true);
    expect(config.intl?.default).toBe("pl");
    expect(config.intl?.locales).toEqual(["pl", "en"]);
  });

  it("resolves through VeprConfigProvider and IoC container", async () => {
    const configContent = `
      export default {
        privatePath: "/dashboard",
      };
    `;
    fs.writeFileSync(path.join(tmpDir, "vepr.config.ts"), configContent);

    const container = new Container();
    container.register({
      token: VEPR_CONFIG,
      useClass: VeprConfigProvider,
      singleton: true,
    });

    const provider = await container.resolve(VEPR_CONFIG);
    const config = await provider.get();
    expect(config.privatePath).toBe("/dashboard");
  });

  it("throws error if invoked on client (window !== undefined)", async () => {
    (globalThis as any).window = {};
    try {
      await expect(getVeprConfig()).rejects.toThrow(
        "getVeprConfig can only be called on the server.",
      );
    } finally {
      delete (globalThis as any).window;
    }
  });
});
