# create-vepr

`create-vepr` is the official CLI initializer for scaffolding [Vepr](https://vepr.eu) applications from GitHub templates. It is built on `@vepr/core/cli` (`ConsoleApplication`, `Command`, `Output`, `withSpinner`) and downloads templates using `giget`.

## Key features

- **Powered by `@vepr/core/cli`**: Uses `ConsoleApplication` in standalone mode (`includeBuiltins: false`, `defaultCommand: "create"`) with `BufferedOutput` testability and TTY-aware styling.
- **GitHub template resolution**: Downloads templates from `gh:vepr-lab/vepr/templates/<template>` using `giget`.
- **Automatic package manager detection**: Detects `bun`, `pnpm`, `yarn`, or `npm` from `npm_config_user_agent` and runs the corresponding install command.
- **Safe directory handling**: Prompts for confirmation before overwriting a non-empty target directory.

## Usage

Run `create-vepr` with your preferred package manager without installing it globally:

```bash
bun create vepr
```

```bash
npm create vepr@latest
```

```bash
pnpm create vepr
```

```bash
yarn create vepr
```

You can also pass the project directory and options directly:

```bash
bun create vepr my-app --template=basic-next --no-install
```

Or install it globally:

```bash
npm i -g create-vepr
create-vepr my-app
```

## CLI options

| Argument / Flag | Type | Default | Description |
| --- | --- | --- | --- |
| `projectDir` | Positional string | - | Target project directory (prompted if omitted, defaults to `my-vepr-app`). |
| `--template=<name>` | String | `basic-next` | Template name under `vepr-lab/vepr/templates`. |
| `--no-install` | Boolean | `false` | Skip automatic dependency installation after downloading the template. |
| `--no-interaction`, `-n` | Boolean | `false` | Run without interactive prompts (uses defaults or fails on missing required input). |
| `--help`, `-h` | Boolean | `false` | Display CLI usage and available options. |
| `--version`, `-V` | Boolean | `false` | Display the current `create-vepr` version. |

## Programmatic API

In addition to the CLI binary (`./bin/create-vepr.js`), `create-vepr` exports `CreateAppCommand`, `CreateVeprProvider`, and `runCreateVepr`:

```ts
import { runCreateVepr } from "create-vepr";

const exitCode = await runCreateVepr({
  argv: ["my-app", "--no-install"],
});
```
