# Scaffolding and templates maintenance

This guide explains the architecture, build lifecycle, template synchronization,
and local testing workflows for `create-vepr` (`packages/create-vepr`).

`create-vepr` is the official CLI tool built on `@vepr/core/cli` and `giget` that
developers use to initialize new Vepr applications directly from
`vepr-lab/vepr/templates/*`.

## Repository layout and sources of truth

Starter templates live at the repository root under `templates/` (`basic-next`
and `base-hono`), while `packages/create-vepr` contains the standalone CLI
package:

```text
vepr-repo/
├── templates/                     # Starter templates (source of truth)
│   ├── basic-next/
│   └── base-hono/
└── packages/
    └── create-vepr/
        ├── bin/create-vepr.js     # Executable entry point
        ├── src/                   # CLI source (TypeScript on @vepr/core/cli)
        └── tests/                 # CLI unit tests
```

`create-vepr` downloads templates remotely from GitHub
(`gh:vepr-lab/vepr/templates/<template>`, defaulting to `basic-next`). It does
not bundle local `templates/` directories inside `packages/create-vepr`.

## Build lifecycle

`packages/create-vepr/package.json` compiles the TypeScript CLI source to
`packages/create-vepr/dist`:

```bash
cd packages/create-vepr
bun run build
```

This runs `rimraf dist && tsc`.

## Scaffolding execution workflow

When a developer runs `bun create vepr my-app` or `npx create-vepr my-app`:

1. **Argument and option parsing (`@vepr/core/cli`):** Resolves optional
   `projectDir`, `--template=<name>` (defaults to `basic-next`),
   `--no-install`, `--help`, and `--version`.
2. **Update check:** Checks npm for a newer `create-vepr` release with an
   interactive spinner and asks whether to continue if an update exists.
3. **Interactive prompts:** Prompts for `projectDir` when omitted and confirms
   before overwriting a non-empty directory.
4. **Template download (`giget`):** Downloads
   `gh:vepr-lab/vepr/templates/<template>` into the target directory.
5. **Manifest normalization:** Updates `name` in the generated `package.json`.
6. **Package manager detection and install:** Detects `bun`, `pnpm`, `yarn`, or
   `npm` from `npm_config_user_agent`, then runs install unless `--no-install`
   is passed.
7. **AI Agent Skill prompt:** Prompts whether to install the Vepr AI Agent
   Skill (`skills.sh`) via `bunx skills add vepr-lab/vepr` or
   `npx skills add vepr-lab/vepr`.

## Package version synchronization rules

When framework packages (`@vepr/core`, `@vepr/orm`, `@vepr/auth`, etc.) receive
a new release, maintainers must keep dependency versions aligned in
`templates/basic-next/package.json` and `templates/base-hono/package.json`.

<!-- prettier-ignore -->
> [!WARNING]
> If package versions in `templates/*/package.json` are not updated after a
> framework release, users who scaffold new projects will receive outdated
> dependencies or mismatched peer dependencies.

## Local verification and testing

Maintainers should verify `create-vepr` with its automated test suite and local
CLI execution.

### 1. Automated test suite

Run the test suite from within `packages/create-vepr`:

```bash
cd packages/create-vepr
bun run test
```

### 2. Manual local test run

To test the CLI locally without publishing to npm:

```bash
# 1. Build the CLI
cd packages/create-vepr
bun run build

# 2. Run the CLI against a scratch directory
node ./bin/create-vepr.js /tmp/vepr-test-app --template=basic-next --no-install

# 3. Clean up
rm -rf /tmp/vepr-test-app
```
