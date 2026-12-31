import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BufferedOutput, commands } from "@vepr/core/cli";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runCreateVepr } from "../src/index.js";
import { isNewerVersion } from "../src/update-check.js";

let root: string;

beforeEach(() => {
  commands.clear();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "create-vepr-"));
});

afterEach(() => {
  commands.clear();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("create-vepr", () => {
  it("reports its own binary name and version with --version", async () => {
    const pkg = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    const output = new BufferedOutput();
    const code = await runCreateVepr({ argv: ["--version"], output, root });

    expect(code).toBe(0);
    expect(output.text()).toBe(`create-vepr ${pkg.version}`);
  });

  it("shows help for the default create command with --help", async () => {
    const output = new BufferedOutput();
    const code = await runCreateVepr({ argv: ["--help"], output, root });

    expect(code).toBe(0);
    const text = output.text();
    expect(text).toContain("Usage:");
    expect(text).toContain("create [<projectDir>]");
    expect(text).toContain("--template=basic-next");
  });

  it("scaffolds a project directory using the default command and updates package.json", async () => {
    const output = new BufferedOutput();
    output.queueAnswer("n");
    const downloaded: Array<{ source: string; dir: string }> = [];

    const code = await runCreateVepr({
      argv: ["my-app", "--no-install"],
      root,
      output,
      updateChecker: async () => null,
      downloader: async (source, opts) => {
        downloaded.push({ source, dir: opts.dir });
        fs.mkdirSync(opts.dir, { recursive: true });
        fs.writeFileSync(
          path.join(opts.dir, "package.json"),
          JSON.stringify({ name: "basic-next", version: "0.1.0" }),
        );
      },
    });

    expect(code).toBe(0);
    expect(downloaded).toEqual([
      {
        source: "gh:vepr-lab/vepr/templates/basic-next",
        dir: path.join(root, "my-app"),
      },
    ]);

    const pkg = JSON.parse(
      fs.readFileSync(path.join(root, "my-app", "package.json"), "utf-8"),
    ) as { name: string };
    expect(pkg.name).toBe("my-app");
    expect(output.text()).toContain("Project created in my-app");
  });

  it("checks for updates before creating and asks whether to continue", async () => {
    const declinedOutput = new BufferedOutput();
    declinedOutput.queueAnswer("n");
    let downloadedCount = 0;

    const declinedCode = await runCreateVepr({
      argv: ["my-app", "--no-install"],
      root,
      output: declinedOutput,
      updateChecker: async () => "0.2.0",
      downloader: async () => {
        downloadedCount += 1;
      },
    });

    expect(declinedCode).toBe(1);
    expect(downloadedCount).toBe(0);
    expect(declinedOutput.text()).toContain(
      "A new version of create-vepr is available (0.2.0)",
    );

    const acceptedOutput = new BufferedOutput();
    acceptedOutput.queueAnswer("y");
    acceptedOutput.queueAnswer("n");
    const acceptedCode = await runCreateVepr({
      argv: ["my-app", "--no-install"],
      root,
      output: acceptedOutput,
      updateChecker: async () => "0.2.0",
      downloader: async (_source, opts) => {
        fs.mkdirSync(opts.dir, { recursive: true });
      },
    });

    expect(acceptedCode).toBe(0);
    expect(acceptedOutput.text()).toContain("Project created in my-app");

    expect(isNewerVersion("0.1.0", "0.2.0")).toBe(true);
    expect(isNewerVersion("0.1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("1.0.0", "0.9.9")).toBe(false);
  });

  it("asks whether to install the Vepr AI Agent Skill and invokes skillInstaller when confirmed", async () => {
    const output = new BufferedOutput();
    output.queueAnswer("y");
    const installedIn: string[] = [];

    const code = await runCreateVepr({
      argv: ["my-app", "--no-install"],
      root,
      output,
      updateChecker: async () => null,
      downloader: async (_source, opts) => {
        fs.mkdirSync(opts.dir, { recursive: true });
      },
      skillInstaller: async (cwd) => {
        installedIn.push(cwd);
      },
    });

    expect(code).toBe(0);
    expect(installedIn).toEqual([path.join(root, "my-app")]);
    expect(output.text()).toContain("Vepr AI Agent Skill installed.");
  });
});
