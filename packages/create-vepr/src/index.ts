import fs from "node:fs";
import { Application, ServiceProvider } from "@vepr/core";
import {
  type CommandEntry,
  ConsoleApplication,
  type Output,
} from "@vepr/core/cli";
import {
  CreateAppCommand,
  type DownloadTemplateFn,
  type SkillInstallerFn,
} from "./commands/create-app.js";
import { checkForUpdate, type UpdateCheckerFn } from "./update-check.js";

export {
  CreateAppCommand,
  type DownloadTemplateFn,
  type SkillInstallerFn,
  type UpdateCheckerFn,
};

export class CreateVeprProvider extends ServiceProvider {
  constructor(
    container: ConstructorParameters<typeof ServiceProvider>[0],
    private readonly options: {
      downloader?: DownloadTemplateFn;
      updateChecker?: UpdateCheckerFn;
      skillInstaller?: SkillInstallerFn;
    } = {},
  ) {
    super(container);
  }

  override commands(): CommandEntry[] {
    const { downloader, updateChecker, skillInstaller } = this.options;
    if (!downloader && !updateChecker && !skillInstaller) {
      return [CreateAppCommand];
    }
    return [
      class ConfiguredCreateAppCommand extends CreateAppCommand {
        constructor(
          context: ConstructorParameters<typeof CreateAppCommand>[0],
        ) {
          super(context, { downloader, updateChecker, skillInstaller });
        }
      },
    ];
  }

  override register(): void {}
}

function readPackageVersion(): string {
  try {
    const manifest = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf-8"),
    ) as { version?: string };
    return manifest.version ?? "0.1.0";
  } catch {
    return "0.1.0";
  }
}

export interface RunCreateVeprOptions {
  argv?: string[];
  root?: string;
  output?: Output;
  downloader?: DownloadTemplateFn;
  updateChecker?: UpdateCheckerFn;
  skillInstaller?: SkillInstallerFn;
}

export async function runCreateVepr(
  options: RunCreateVeprOptions = {},
): Promise<number> {
  const version = readPackageVersion();
  const updateChecker =
    options.updateChecker ?? (() => checkForUpdate("create-vepr", version));

  const application = Application.configure()
    .isolated()
    .use(
      (c) =>
        new CreateVeprProvider(c, {
          downloader: options.downloader,
          updateChecker,
          skillInstaller: options.skillInstaller,
        }),
    )
    .create();

  return new ConsoleApplication({
    name: "create-vepr",
    version,
    argv: options.argv,
    root: options.root ?? process.cwd(),
    output: options.output,
    application,
    includeBuiltins: false,
    defaultCommand: "create",
    loadEnv: false,
    chdir: false,
  }).run();
}
