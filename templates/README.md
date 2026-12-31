# Vepr starter templates

The `templates/` directory contains the starter templates consumed by the
`create-vepr` scaffolding CLI.

When developers run `bun create vepr my-app` (or `npx create-vepr my-app`),
`create-vepr` downloads the selected template directly from
`gh:vepr-lab/vepr/templates/<template>` using `giget`, updates the generated
`package.json`, and installs dependencies.

## Source of truth

`templates/` is the single source of truth for starter applications:

- Maintainers edit starter files, configurations, and dependencies directly in
  `templates/<template>/`.
- `create-vepr` does not bundle a copied `templates/` directory in its npm
  package; it fetches templates directly from the `vepr-lab/vepr` repository on
  GitHub.

<!-- prettier-ignore -->
> [!NOTE]
> Because `create-vepr` downloads templates from GitHub (`main` branch), changes
> to `templates/` take effect for users as soon as they are merged into `main`.

## Available templates

The directory includes the following starter templates:

- **`basic-next`:** A starter application configured with Next.js App Router,
  React 19, Tailwind CSS, and the Vepr composition root (`lib/vepr.ts`). It
  includes authentication, database migrations, and queue job examples out of
  the box.
- **`base-hono`:** A lightweight Hono API starter configured with
  `@vepr/core/hono` (`HonoTransportServiceProvider`, `veprHonoMiddleware`),
  `@vepr/orm`, migrations, validation, and cache examples.

## Dependency synchronization

Maintainers must keep `@vepr/*` dependencies in `templates/*/package.json`
aligned with the published framework versions.

When `@vepr/core`, `@vepr/orm`, or `@vepr/auth` are released, ensure the
corresponding versions in `templates/basic-next/package.json` and
`templates/base-hono/package.json` match the workspace versions so new projects
install compatible packages.

## Local testing

You can verify `create-vepr` locally after building the package:

```bash
# 1. Build create-vepr
cd packages/create-vepr
bun run build

# 2. Run automated tests
bun run test

# 3. Test scaffolding into a temporary path (downloads from GitHub)
node ./bin/create-vepr.js /tmp/vepr-test-app --template=basic-next --no-install

# 4. Clean up the test directory
rm -rf /tmp/vepr-test-app
```

## Related documentation

For more details on scaffolding and releases:

- [Templates & Scaffolding Maintainer Notes](../docs/maintainer-notes/templates-and-scaffolding.md)
- [Release and Versioning Runbook](../docs/maintainer-notes/release-and-versioning.md)
