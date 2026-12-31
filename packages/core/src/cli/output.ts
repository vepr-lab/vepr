import { createInterface } from "node:readline/promises";
import { AppError } from "../errors/app-error.js";

/**
 * Output port used by every command.
 *
 * Commands never write to `console` directly: the console renders through this
 * port so output can be captured in tests (`BufferedOutput`), decorated with
 * ANSI only on a TTY, and silenced with `--quiet`.
 */

export type OutputLevel = "plain" | "info" | "success" | "warn" | "error";

export type TextStyle = "bold" | "dim" | "red" | "green" | "yellow" | "cyan";

export interface OutputEntry {
  level: OutputLevel;
  message: string;
}

export interface AskOptions {
  default?: string;
}

export interface ConfirmOptions {
  default?: boolean;
}

export interface SelectChoice<T extends string = string> {
  label: string;
  value: T;
}

export interface SelectOptions<T extends string = string> {
  default?: T;
}

export interface MultiSelectOptions<T extends string = string> {
  default?: T[];
  min?: number;
}

export interface Spinner {
  update(message: string): void;
  succeed(message?: string): void;
  fail(message?: string): void;
  warn(message?: string): void;
  stop(): void;
}

export interface Output {
  /** Writes a line as-is, without a level prefix. */
  writeln(line?: string): void;
  info(message: string): void;
  success(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  /** Renders a table; omit `headers` for a headerless list. */
  table(headers: string[] | undefined, rows: string[][]): void;
  ask(question: string, options?: AskOptions): Promise<string>;
  confirm(question: string, options?: ConfirmOptions): Promise<boolean>;
  select<T extends string = string>(
    question: string,
    choices: ReadonlyArray<T | SelectChoice<T>>,
    options?: SelectOptions<T>,
  ): Promise<T>;
  multiSelect<T extends string = string>(
    question: string,
    choices: ReadonlyArray<T | SelectChoice<T>>,
    options?: MultiSelectOptions<T>,
  ): Promise<T[]>;
  spinner(message: string): Spinner;
  /** Applies an optional ANSI text style when rendering to a TTY. */
  style?(style: TextStyle, text: string): string;
}

/** Runs an async task with a spinner, calling `succeed()` or `fail()` automatically. */
export async function withSpinner<T>(
  output: Output,
  message: string,
  task: (spinner: Spinner) => Promise<T>,
): Promise<T> {
  const active = output.spinner(message);
  try {
    const result = await task(active);
    active.succeed();
    return result;
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    active.fail(`${message}: ${detail}`);
    throw error;
  }
}

/** Applies a {@link TextStyle} if the output supports ANSI styling. */
export function formatStyled(
  output: Output,
  style: TextStyle,
  text: string,
): string {
  return output.style ? output.style(style, text) : text;
}

/** Whether ANSI escapes should be emitted for the given stream. */
export function supportsAnsi(
  stream: { isTTY?: boolean } | undefined,
  override?: boolean,
): boolean {
  if (override !== undefined) return override;
  if (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== "")
    return false;
  if (process.env.FORCE_COLOR !== undefined && process.env.FORCE_COLOR !== "0")
    return true;
  return Boolean(stream?.isTTY);
}

const CODES = {
  reset: "\u001b[0m",
  bold: "\u001b[1m",
  dim: "\u001b[2m",
  red: "\u001b[31m",
  green: "\u001b[32m",
  yellow: "\u001b[33m",
  cyan: "\u001b[36m",
} as const;

const ANSI_CSI_PATTERN = new RegExp(
  `${String.fromCharCode(27)}\\[[0-9;]*m`,
  "g",
);

function visibleLength(text: string): number {
  return text.replace(ANSI_CSI_PATTERN, "").length;
}

function normalizeChoices<T extends string>(
  choices: ReadonlyArray<T | SelectChoice<T>>,
  method: string,
): Array<SelectChoice<T>> {
  if (choices.length === 0) {
    throw AppError.BadRequest(`${method} requires at least one choice.`);
  }
  return choices.map((c) =>
    typeof c === "string" ? { label: c, value: c } : c,
  );
}

function resolveChoiceToken<T extends string>(
  token: string,
  normalized: Array<SelectChoice<T>>,
  question: string,
): T {
  const asNumber = Number(token);
  if (
    Number.isInteger(asNumber) &&
    asNumber >= 1 &&
    asNumber <= normalized.length
  ) {
    const picked = normalized[asNumber - 1];
    if (picked) return picked.value;
  }

  const byValue = normalized.find(
    (c) => c.value === token || c.label === token,
  );
  if (byValue) return byValue.value;

  throw AppError.BadRequest(`Invalid selection "${token}" for "${question}".`);
}

function parseMultiSelectAnswer<T extends string>(
  raw: string,
  normalized: Array<SelectChoice<T>>,
  question: string,
  options: MultiSelectOptions<T>,
): T[] {
  const trimmed = raw.trim();
  let selected: T[];
  if (!trimmed) {
    selected = options.default ? [...options.default] : [];
  } else {
    const seen = new Set<T>();
    selected = [];
    for (const part of trimmed.split(",")) {
      const token = part.trim();
      if (!token) continue;
      const val = resolveChoiceToken(token, normalized, question);
      if (!seen.has(val)) {
        seen.add(val);
        selected.push(val);
      }
    }
  }

  if (options.min !== undefined && selected.length < options.min) {
    throw AppError.BadRequest(
      `"${question}" requires at least ${options.min} selection(s).`,
    );
  }

  return selected;
}

/** Renders table rows as aligned plain-text lines. */
export function renderTable(
  headers: string[] | undefined,
  rows: string[][],
  gap = 2,
): string[] {
  const widths: number[] = [];

  const consider = (cells: string[]): void => {
    cells.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] ?? 0, visibleLength(cell));
    });
  };

  if (headers) consider(headers);
  for (const row of rows) consider(row);

  const format = (cells: string[]): string =>
    cells
      .map((cell, index) => {
        if (index === cells.length - 1) return cell;
        const pad = Math.max(0, (widths[index] ?? 0) - visibleLength(cell));
        return `${cell}${" ".repeat(pad)}`;
      })
      .join(" ".repeat(gap))
      .trimEnd();

  const lines: string[] = [];
  if (headers) {
    lines.push(format(headers));
    lines.push(
      widths
        .map((width) => "-".repeat(width))
        .join(" ".repeat(gap))
        .trimEnd(),
    );
  }
  for (const row of rows) lines.push(format(row));

  return lines;
}

export interface ConsoleOutputOptions {
  stdout?: NodeJS.WriteStream | { write(chunk: string): unknown };
  stderr?: NodeJS.WriteStream | { write(chunk: string): unknown };
  stdin?: NodeJS.ReadStream;
  ansi?: boolean;
  /** Set to `false` to make prompts fail instead of hanging in CI. */
  interactive?: boolean;
}

export class ConsoleOutput implements Output {
  private readonly stdout: { write(chunk: string): unknown };
  private readonly stderr: { write(chunk: string): unknown };
  private readonly stdin: NodeJS.ReadStream | undefined;
  private readonly ansi: boolean;
  private readonly interactive: boolean;

  constructor(options: ConsoleOutputOptions = {}) {
    this.stdout = options.stdout ?? process.stdout;
    this.stderr = options.stderr ?? process.stderr;
    this.stdin = options.stdin ?? process.stdin;
    this.ansi = supportsAnsi(this.stdout as { isTTY?: boolean }, options.ansi);
    this.interactive =
      options.interactive ??
      Boolean((this.stdin as { isTTY?: boolean })?.isTTY);
  }

  private paint(code: keyof typeof CODES, text: string): string {
    return this.ansi ? `${CODES[code]}${text}${CODES.reset}` : text;
  }

  style(style: TextStyle, text: string): string {
    return this.paint(style, text);
  }

  spinner(message: string): Spinner {
    const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
    let current = message;
    let frameIndex = 0;
    let done = false;

    const renderFrame = () => {
      const frame = this.paint(
        "cyan",
        frames[frameIndex % frames.length] ?? "⠋",
      );
      this.stdout.write(`\r\u001b[2K${frame} ${current}`);
      frameIndex += 1;
    };

    const timer = this.ansi
      ? (() => {
          renderFrame();
          const handle = setInterval(renderFrame, 80);
          handle.unref?.();
          return handle;
        })()
      : null;

    if (!this.ansi) {
      this.info(current);
    }

    const finish = (action?: () => void) => {
      if (done) return;
      done = true;
      if (timer) {
        clearInterval(timer);
        this.stdout.write("\r\u001b[2K");
      }
      action?.();
    };

    return {
      update: (next: string) => {
        if (done) return;
        current = next;
        if (this.ansi) {
          renderFrame();
        }
      },
      succeed: (next?: string) => finish(() => this.success(next ?? current)),
      fail: (next?: string) => finish(() => this.error(next ?? current)),
      warn: (next?: string) => finish(() => this.warn(next ?? current)),
      stop: () => finish(),
    };
  }

  writeln(line = ""): void {
    this.stdout.write(`${line}\n`);
  }

  info(message: string): void {
    this.writeln(`${this.paint("cyan", "›")} ${message}`);
  }

  success(message: string): void {
    this.writeln(`${this.paint("green", "✔")} ${message}`);
  }

  warn(message: string): void {
    this.stderr.write(`${this.paint("yellow", "!")} ${message}\n`);
  }

  error(message: string): void {
    this.stderr.write(`${this.paint("red", "✖")} ${message}\n`);
  }

  table(headers: string[] | undefined, rows: string[][]): void {
    const lines = renderTable(headers, rows);
    if (headers) {
      const [header = "", rule = "", ...body] = lines;
      this.writeln(this.paint("bold", header));
      this.writeln(this.paint("dim", rule));
      for (const line of body) this.writeln(line);
      return;
    }
    for (const line of lines) this.writeln(line);
  }

  async ask(question: string, options: AskOptions = {}): Promise<string> {
    this.assertInteractive(question);
    const prompt = options.default
      ? `${question} [${options.default}] `
      : `${question} `;
    const readline = createInterface({
      input: this.stdin as NodeJS.ReadStream,
      output: this.stdout as NodeJS.WritableStream,
    });

    try {
      const answer = (await readline.question(prompt)).trim();
      return answer || options.default || "";
    } finally {
      readline.close();
    }
  }

  async confirm(
    question: string,
    options: ConfirmOptions = {},
  ): Promise<boolean> {
    const suffix = options.default === false ? "[y/N]" : "[Y/n]";
    const answer = (
      await this.ask(`${question} ${suffix}`, { default: "" })
    ).toLowerCase();

    if (!answer) return options.default ?? true;
    return answer === "y" || answer === "yes";
  }

  async select<T extends string = string>(
    question: string,
    choices: ReadonlyArray<T | SelectChoice<T>>,
    options: SelectOptions<T> = {},
  ): Promise<T> {
    const normalized = normalizeChoices(choices, "select()");

    this.writeln(question);
    normalized.forEach((choice, index) => {
      const marker =
        options.default !== undefined && choice.value === options.default
          ? this.paint("cyan", " (default)")
          : "";
      this.writeln(
        `  ${this.paint("green", `${index + 1})`)} ${choice.label}${marker}`,
      );
    });

    const raw = (
      await this.ask("Select an option", {
        default: options.default,
      })
    ).trim();

    if (!raw && options.default !== undefined) {
      return options.default;
    }

    return resolveChoiceToken(raw, normalized, question);
  }

  async multiSelect<T extends string = string>(
    question: string,
    choices: ReadonlyArray<T | SelectChoice<T>>,
    options: MultiSelectOptions<T> = {},
  ): Promise<T[]> {
    const normalized = normalizeChoices(choices, "multiSelect()");
    const defaults = new Set(options.default ?? []);

    this.writeln(question);
    normalized.forEach((choice, index) => {
      const marker = defaults.has(choice.value)
        ? this.paint("cyan", " (default)")
        : "";
      this.writeln(
        `  ${this.paint("green", `${index + 1})`)} ${choice.label}${marker}`,
      );
    });

    const raw = await this.ask("Select options (comma-separated)", {
      default: options.default?.join(","),
    });

    return parseMultiSelectAnswer(raw, normalized, question, options);
  }

  private assertInteractive(question: string): void {
    if (this.interactive) return;
    throw AppError.BadRequest(
      `Cannot ask "${question}" because the console is not running in an interactive terminal. Pass the value as an argument or an option instead.`,
    );
  }
}

/**
 * In-memory output used by tests: captures every entry and replays queued
 * answers for `ask()`/`confirm()`.
 */
export class BufferedOutput implements Output {
  readonly entries: OutputEntry[] = [];
  private answers: string[] = [];

  /** Queues an answer for the next `ask()`/`confirm()` call. */
  queueAnswer(answer: string): this {
    this.answers.push(answer);
    return this;
  }

  /** Rendered text of every entry, one line per entry. */
  get lines(): string[] {
    return this.entries.map((entry) => entry.message);
  }

  text(): string {
    return this.lines.join("\n");
  }

  find(level: OutputLevel): string[] {
    return this.entries
      .filter((entry) => entry.level === level)
      .map((entry) => entry.message);
  }

  writeln(line = ""): void {
    this.entries.push({ level: "plain", message: line });
  }

  info(message: string): void {
    this.entries.push({ level: "info", message });
  }

  success(message: string): void {
    this.entries.push({ level: "success", message });
  }

  warn(message: string): void {
    this.entries.push({ level: "warn", message });
  }

  error(message: string): void {
    this.entries.push({ level: "error", message });
  }

  spinner(message: string): Spinner {
    let current = message;
    let done = false;
    const finish = (action?: () => void) => {
      if (done) return;
      done = true;
      action?.();
    };
    return {
      update: (next: string) => {
        if (!done) current = next;
      },
      succeed: (next?: string) => finish(() => this.success(next ?? current)),
      fail: (next?: string) => finish(() => this.error(next ?? current)),
      warn: (next?: string) => finish(() => this.warn(next ?? current)),
      stop: () => finish(),
    };
  }

  table(headers: string[] | undefined, rows: string[][]): void {
    for (const line of renderTable(headers, rows)) this.writeln(line);
  }

  async ask(question: string, options: AskOptions = {}): Promise<string> {
    const answer = this.answers.shift();
    if (answer === undefined) {
      throw AppError.BadRequest(
        `BufferedOutput has no queued answer for "${question}". Queue one with queueAnswer().`,
      );
    }
    return answer || options.default || "";
  }

  async confirm(
    question: string,
    options: ConfirmOptions = {},
  ): Promise<boolean> {
    const answer = (await this.ask(question, { default: "" })).toLowerCase();
    if (!answer) return options.default ?? true;
    return answer === "y" || answer === "yes";
  }

  async select<T extends string = string>(
    question: string,
    choices: ReadonlyArray<T | SelectChoice<T>>,
    options: SelectOptions<T> = {},
  ): Promise<T> {
    const normalized = normalizeChoices(choices, "select()");
    const answer = (
      await this.ask(question, { default: options.default })
    ).trim();

    return resolveChoiceToken(answer, normalized, question);
  }

  async multiSelect<T extends string = string>(
    question: string,
    choices: ReadonlyArray<T | SelectChoice<T>>,
    options: MultiSelectOptions<T> = {},
  ): Promise<T[]> {
    const normalized = normalizeChoices(choices, "multiSelect()");
    const answer = await this.ask(question, {
      default: options.default?.join(","),
    });

    return parseMultiSelectAnswer(answer, normalized, question, options);
  }
}

/**
 * Wraps an output so an unattended run can never block on a prompt.
 *
 * Used for `--no-interaction` (and, in effect, for any non-TTY run a caller
 * wires up the same way): a question that declares a default takes that default
 * - so `confirm()` guards resolve to "no" - and a question without one fails
 * loudly instead of waiting for a terminal that is not there. Commands that only
 * change the database behind a confirmation therefore stay safe in CI: the run
 * either aborts with a clear message or the caller passes `--force` to say yes
 * explicitly.
 */
export class NonInteractiveOutput implements Output {
  constructor(private readonly inner: Output) {}

  writeln(line?: string): void {
    this.inner.writeln(line);
  }

  info(message: string): void {
    this.inner.info(message);
  }

  success(message: string): void {
    this.inner.success(message);
  }

  warn(message: string): void {
    this.inner.warn(message);
  }

  error(message: string): void {
    this.inner.error(message);
  }

  style(style: TextStyle, text: string): string {
    return this.inner.style ? this.inner.style(style, text) : text;
  }

  spinner(message: string): Spinner {
    return this.inner.spinner(message);
  }

  table(headers: string[] | undefined, rows: string[][]): void {
    this.inner.table(headers, rows);
  }

  async ask(question: string, options: AskOptions = {}): Promise<string> {
    if (options.default !== undefined) return options.default;

    throw AppError.BadRequest(
      `${question} requires an answer, but the console runs with --no-interaction. Pass it as an argument or an option instead.`,
    );
  }

  async confirm(
    question: string,
    options: ConfirmOptions = {},
  ): Promise<boolean> {
    if (options.default !== undefined) return options.default;

    throw AppError.BadRequest(
      `${question} requires a confirmation, but the console runs with --no-interaction. Re-run with --force to accept it unattended.`,
    );
  }

  async select<T extends string = string>(
    question: string,
    _choices: ReadonlyArray<T | SelectChoice<T>>,
    options: SelectOptions<T> = {},
  ): Promise<T> {
    if (options.default !== undefined) return options.default;

    throw AppError.BadRequest(
      `${question} requires a selection, but the console runs with --no-interaction. Pass it as an argument or an option instead.`,
    );
  }

  async multiSelect<T extends string = string>(
    question: string,
    _choices: ReadonlyArray<T | SelectChoice<T>>,
    options: MultiSelectOptions<T> = {},
  ): Promise<T[]> {
    if (options.default !== undefined) return [...options.default];

    throw AppError.BadRequest(
      `${question} requires selections, but the console runs with --no-interaction. Pass it as an argument or an option instead.`,
    );
  }
}
