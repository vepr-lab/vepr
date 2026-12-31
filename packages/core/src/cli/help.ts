import {
  type CommandDescriptor,
  type CommandRegistryLike,
  commandHidden,
} from "./command.js";
import { formatStyled, type Output } from "./output.js";
import { formatUsage } from "./signature.js";
import { kernelVersion } from "./version.js";

const GLOBAL_OPTIONS: ReadonlyArray<[string, string]> = [
  ["-h, --help", "Display help for the given command"],
  ["-q, --quiet", "Do not output any message"],
  ["-v, --verbose", "Increase the verbosity of messages"],
  ["-V, --version", "Display the Vepr console version"],
  ["-f, --force", "Skip interactive confirmation prompts"],
  ["    --env=ENV", "Override the application environment"],
];

function writeAlignedRows(
  output: Output,
  rows: ReadonlyArray<[string, string]>,
  width: number,
): void {
  for (const [label, description] of rows) {
    const padded = label.padEnd(width);
    output.writeln(
      `  ${formatStyled(output, "green", padded)}  ${description}`,
    );
  }
}

function groupCommands(descriptors: CommandDescriptor[]): {
  root: CommandDescriptor[];
  groups: Map<string, CommandDescriptor[]>;
} {
  const namespaces = new Set<string>();
  for (const descriptor of descriptors) {
    const colon = descriptor.name.indexOf(":");
    if (colon > 0) {
      namespaces.add(descriptor.name.slice(0, colon));
    }
  }

  const root: CommandDescriptor[] = [];
  const groups = new Map<string, CommandDescriptor[]>();

  for (const descriptor of descriptors) {
    const colon = descriptor.name.indexOf(":");
    const groupName =
      colon > 0
        ? descriptor.name.slice(0, colon)
        : namespaces.has(descriptor.name)
          ? descriptor.name
          : null;

    if (!groupName) {
      root.push(descriptor);
      continue;
    }

    const list = groups.get(groupName) ?? [];
    list.push(descriptor);
    groups.set(groupName, list);
  }

  return { root, groups };
}

/** Renders the console banner and the list of available commands. */
export function renderCommandList(
  registry: CommandRegistryLike,
  output: Output,
  version = kernelVersion(),
  env = process.env.NODE_ENV ?? "development",
): void {
  const descriptors = registry
    .all()
    .filter(
      (descriptor) =>
        !descriptor.hidden && !commandHidden(descriptor.entry, env),
    );
  const maxWidth = Math.max(
    ...GLOBAL_OPTIONS.map(([name]) => name.length),
    ...descriptors.map((d) => d.name.length),
    0,
  );

  output.writeln(
    `${formatStyled(output, "bold", "Vepr console")} ${formatStyled(output, "green", version)}`,
  );
  output.writeln();
  output.writeln(formatStyled(output, "yellow", "Usage:"));
  output.writeln("  vepr <command> [options]");
  output.writeln();
  output.writeln(formatStyled(output, "yellow", "Options:"));
  writeAlignedRows(output, GLOBAL_OPTIONS, maxWidth);
  output.writeln();
  output.writeln(formatStyled(output, "yellow", "Available commands:"));

  const { root, groups } = groupCommands(descriptors);

  if (root.length > 0) {
    writeAlignedRows(
      output,
      root.map((d) => [d.name, d.description]),
      maxWidth,
    );
  }

  const sortedGroups = [...groups.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  for (const [groupName, items] of sortedGroups) {
    output.writeln(` ${formatStyled(output, "yellow", groupName)}`);
    writeAlignedRows(
      output,
      items.map((d) => [d.name, d.description]),
      maxWidth,
    );
  }
}

/** Renders the usage, arguments and options of a single command. */
export function renderCommandHelp(
  descriptor: CommandDescriptor,
  output: Output,
): void {
  const { signature } = descriptor;

  output.writeln(formatStyled(output, "yellow", "Usage:"));
  output.writeln(`  ${formatStyled(output, "bold", formatUsage(signature))}`);

  if (descriptor.description) {
    output.writeln();
    output.writeln(descriptor.description);
  }

  const argRows: Array<[string, string]> = signature.args.map((arg) => [
    `${arg.variadic ? `${arg.name}...` : arg.name}${arg.default !== undefined ? ` (default: ${arg.default})` : ""}`,
    arg.description ?? (arg.required ? "Required." : "Optional."),
  ]);

  const optionRows: Array<[string, string]> = signature.options.map(
    (option) => [
      optionNames(option),
      option.description ??
        (option.flag ? "Flag." : `Value (${option.placeholder ?? "value"}).`),
    ],
  );

  const maxWidth = Math.max(
    ...argRows.map(([name]) => name.length),
    ...optionRows.map(([name]) => name.length),
    0,
  );

  if (argRows.length > 0) {
    output.writeln();
    output.writeln(formatStyled(output, "yellow", "Arguments:"));
    writeAlignedRows(output, argRows, maxWidth);
  }

  if (optionRows.length > 0) {
    output.writeln();
    output.writeln(formatStyled(output, "yellow", "Options:"));
    writeAlignedRows(output, optionRows, maxWidth);
  }
}

function optionNames(option: {
  name: string;
  short?: string;
  flag: boolean;
  placeholder?: string;
}): string {
  const value = option.flag ? "" : `=${option.placeholder ?? "value"}`;
  const alias = option.short ? `, -${option.short}` : "";
  return `--${option.name}${value}${alias}`;
}
