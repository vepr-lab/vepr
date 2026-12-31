# Scaffolding and Templates Maintenance

This guide explains the architecture, build lifecycle, template synchronization, and local testing workflows for `create-vepr` (`packages/create-vepr`).

`create-vepr` is the official CLI tool that developers use to initialize new Vepr applications directly from GitHub repositories or subdirectories using `giget`, `citty`, and `@clack/prompts`.

## Repository layout and sources of truth

Starter templates live at the repository root under `templates/` (for example, `templates/basic-next`), while `packages/create-vepr` contains the standalone CLI package:

```
vepr-repo/
├── templates/                     # Starter templates (source of truth)
│   └── basic-next/
│       ├── app/
│       ├── lib/
│       ├── package.json
│       └── .gitignore
└── packages/
    └── create-vepr/
        ├── cli.js                 # Executable entry point
        ├── src/                   # CLI source (TypeScript)
        └── tests/                 # CLI unit and integration tests
```

`create-vepr` downloads templates remotely from GitHub (`github:vepr-lab/vepr/templates/basic-next` by default, or any repository passed via `--example <git-url>`). It does not bundle local `templates/` directories inside `packages/create-vepr`.

## Build lifecycle

`packages/create-vepr/package.json` compiles the TypeScript CLI source to `packages/create-vepr/dist`:

```bash
cd packages/create-vepr
bun run build
```

This runs `rimraf dist && tsc`.

## Scaffolding execution workflow

When a developer runs `bun create vepr my-app` or `npx create-vepr my-app`:

1. **Argument parsing (`citty`):** Resolves positional `target` directory, `--name`, `--example`, `--skip-install`, `--help`, and `--version`.
2. **Interactive prompts (`@clack/prompts`):** Prompts for any missing project directory or application name when running in an interactive terminal.
3. **GitHub source resolution (`resolveGitHubSource`):** Normalizes GitHub URLs (`https://github.com/...`, `github:...`, `owner/repo`, branch/subpath `#ref` and `/tree/<branch>/...`) into `giget` source strings.
4. **Template download (`giget`):** Downloads the remote template into the target directory.
5. **Manifest normalization and gitignore restoration:** Updates `name` and sets `version` to `"0.0.0"` in the generated `package.json`, and renames any `gitignore` stub file to `.gitignore`.
6. **Package manager detection and install:** Detects `bun`, `pnpm`, `yarn`, or `npm` from `process.versions.bun` and `npm_config_user_agent`, then runs `<package-manager> install` unless `--skip-install` is passed.

## Package version synchronization rules

When framework packages (`@vepr/core`, `@vepr/orm`, `@vepr/auth`, etc.) receive a new release, maintainers must update the dependency versions in `templates/basic-next/package.json`:

```json
{
  "dependencies": {
    "@vepr/core": "1.0.0",
    "next": "16.5.3",
    "react": "19.3.0",
    "react-dom": "19.3.0"
  }
}
```

<!-- prettier-ignore -->
> [!WARNING]
> If package versions in `templates/basic-next/package.json` are not updated after a major or minor framework release, users who scaffold new projects will receive outdated dependencies or mismatched peer dependencies.

## Local verification and testing

Maintainers should verify `create-vepr` with its automated test suite and local CLI execution.

### 1. Automated test suite

Run the test suite from within `packages/create-vepr`:

```bash
cd packages/create-vepr
bun run test
```

The test suite runs Vitest with `npm_config_user_agent=bun` and verifies GitHub URL normalization, manifest rewriting, and scaffolding behavior.

### 2. Manual local test run

To test the CLI locally without publishing to npm:

```bash
# 1. Build the CLI
cd packages/create-vepr
bun run build

# 2. Run the CLI against a scratch directory
node ./cli.js /tmp/vepr-test-app --example https://github.com/vepr-lab/vepr/tree/main/templates/basic-next --skip-install

# 3. Clean up
rm -rf /tmp/vepr-test-app
```
