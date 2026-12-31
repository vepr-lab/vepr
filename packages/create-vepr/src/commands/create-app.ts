import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  Command,
  type CommandInput,
  formatStyled,
  type Output,
  withSpinner,
} from "@vepr/core/cli";
import { downloadTemplate } from "giget";
import type { UpdateCheckerFn } from "../update-check.js";

export type DownloadTemplateFn = (
  source: string,
  options: { dir: string; force?: boolean },
) => Promise<unknown>;

export type SkillInstallerFn = (cwd: string) => Promise<void>;

export interface CreateAppOptions {
  downloader?: DownloadTemplateFn;
  updateChecker?: UpdateCheckerFn;
  skillInstaller?: SkillInstallerFn;
}

function detectPackageManager(): "bun" | "pnpm" | "yarn" | "npm" {
  const userAgent = process.env.npm_config_user_agent ?? "";
  if (userAgent.includes("bun")) return "bun";
  if (userAgent.includes("pnpm")) return "pnpm";
  if (userAgent.includes("yarn")) return "yarn";
  return "npm";
}

function packageManagerCommands(pm: "bun" | "pnpm" | "yarn" | "npm"): {
  install: string;
  dev: string;
} {
  switch (pm) {
    case "bun":
      return { install: "bun install", dev: "bun dev" };
    case "pnpm":
      return { install: "pnpm install", dev: "pnpm dev" };
    case "yarn":
      return { install: "yarn", dev: "yarn dev" };
    case "npm":
      return { install: "npm install", dev: "npm run dev" };
  }
}

function skillInstallCommand(pm: "bun" | "pnpm" | "yarn" | "npm"): string {
  return pm === "bun"
    ? "bunx skills add vepr-lab/vepr"
    : "npx skills add vepr-lab/vepr";
}

function runCommand(command: string, cwd: string): Promise<void> {
  const [cmd, ...args] = command.split(" ");
  if (!cmd) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: "inherit", shell: true });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code ?? 1}`));
    });
    child.on("error", reject);
  });
}

/**
 * `create-vepr` main command implemented on top of `@vepr/core/cli`.
 */
export class CreateAppCommand extends Command {
  static signature =
    "create {projectDir? : Directory for the new Vepr project} {--template=basic-next : Template name from vepr-lab/vepr/templates} {--no-install : Skip installing dependencies}";
  static description = "Initialize a new Vepr Framework application";

  private readonly downloader: DownloadTemplateFn;
  private readonly updateChecker?: UpdateCheckerFn;
  private readonly skillInstaller?: SkillInstallerFn;

  constructor(
    context: ConstructorParameters<typeof Command>[0],
    options: CreateAppOptions = {},
  ) {
    super(context);
    this.downloader =
      options.downloader ??
      ((source, opts) => downloadTemplate(source, { ...opts, dir: opts.dir }));
    this.updateChecker = options.updateChecker;
    this.skillInstaller = options.skillInstaller;
  }

  async handle(input: CommandInput, output: Output): Promise<number> {
    output.writeln(formatStyled(output, "bold", "Create Vepr App"));
    output.writeln();

    if (this.updateChecker) {
      const updateSpinner = output.spinner("Checking for updates...");
      let latest: string | null = null;
      try {
        latest = await this.updateChecker();
      } catch {
        // Update check failures should never block scaffolding.
      }
      if (latest) {
        updateSpinner.warn(
          `A new version of create-vepr is available (${latest}). Update with: npm i -g create-vepr`,
        );
        const proceed = await output.confirm(
          "Continue with the current version?",
          { default: true },
        );
        if (!proceed) {
          output.warn("Operation cancelled.");
          return 1;
        }
        output.writeln();
      } else {
        updateSpinner.stop();
      }
    }

    const argDir = input.argument("projectDir")?.trim();
    const projectDir =
      argDir ||
      (
        await output.ask("Where should we create your project?", {
          default: "my-vepr-app",
        })
      ).trim();

    if (!projectDir) {
      output.error("Project directory is required.");
      return 1;
    }

    const templateOpt = input.option("template");
    const template =
      typeof templateOpt === "string" && templateOpt.trim()
        ? templateOpt.trim()
        : "basic-next";

    const targetPath = path.resolve(this.context.root, projectDir);
    if (fs.existsSync(targetPath) && fs.readdirSync(targetPath).length > 0) {
      const overwrite = await output.confirm(
        `Directory "${projectDir}" is not empty. Continue anyway?`,
        { default: false },
      );
      if (!overwrite) {
        output.warn("Operation cancelled.");
        return 1;
      }
    }

    await withSpinner(
      output,
      `Downloading template "${template}"...`,
      async () => {
        await this.downloader(`gh:vepr-lab/vepr/templates/${template}`, {
          dir: targetPath,
          force: true,
        });
      },
    );

    const pkgPath = path.join(targetPath, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as {
        name?: string;
      };
      pkg.name = path.basename(targetPath);
      fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    }

    const pm = detectPackageManager();
    const cmds = packageManagerCommands(pm);
    const skipInstall = input.option("no-install") === true;

    if (!skipInstall) {
      try {
        await withSpinner(output, `Running ${cmds.install}...`, async () => {
          await runCommand(cmds.install, targetPath);
        });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        output.warn(`Could not install dependencies automatically: ${message}`);
      }
    }

    const installSkill = await output.confirm(
      "Install the Vepr AI Agent Skill (skills.sh)?",
      { default: false },
    );

    if (installSkill) {
      const skillCmd = skillInstallCommand(pm);
      try {
        if (this.skillInstaller) {
          await this.skillInstaller(targetPath);
        } else {
          await runCommand(skillCmd, targetPath);
        }
        output.success("Vepr AI Agent Skill installed.");
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        output.warn(
          `Could not install Vepr AI Agent Skill automatically: ${message}`,
        );
      }
    }

    output.writeln();
    output.success(`Project created in ${projectDir}`);
    output.writeln();
    output.writeln(formatStyled(output, "yellow", "Next steps:"));
    output.writeln(`  ${formatStyled(output, "green", `cd ${projectDir}`)}`);
    if (skipInstall) {
      output.writeln(`  ${formatStyled(output, "green", cmds.install)}`);
    }
    output.writeln(`  ${formatStyled(output, "green", cmds.dev)}`);

    return 0;
  }
}
