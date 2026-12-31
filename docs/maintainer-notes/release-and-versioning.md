# Release, versioning, and CI/CD pipeline

This guide details the versioning lifecycle, alpha prerelease workflow,
dependency alignment rules, and the automated GitHub Actions release pipeline
used to publish packages across the Vepr monorepo.

---

## 1. Versioning with Changesets

The monorepo uses [Changesets](https://github.com/changesets/changesets) to track
intent, write changelogs, and bump semver versions.

### Creating a changeset

When you open a pull request or commit a feature, fix, or breaking change to any
package under `packages/`:

1. Run the changeset command:
   ```bash
   bun run changeset
   ```
2. Select which packages are modified using the interactive prompt.
3. Choose the bump type (`patch`, `minor`, or `major`).
4. Write a concise, descriptive explanation of the change.
5. Commit the generated file under `.changeset/<random-name>.md`.

### Applying version bumps locally

Because `.changeset/config.json` uses `@changesets/changelog-github`, generating
changelog entries requires a `GITHUB_TOKEN`:

```bash
GITHUB_TOKEN=$(gh auth token) bun run version-packages
```

This command consumes `.changeset/*.md` files, updates `version` fields and
internal `@vepr/*` dependency ranges in `package.json`, and updates
`CHANGELOG.md`.

---

## 2. Alpha prerelease workflow (`*.alpha-*`)

Instead of npm staged publishing, Vepr uses Changesets **prerelease mode** with
the `alpha` tag so packages can be published and tested under `*-alpha.*`
versions (for example, `0.0.1-alpha.0`, `0.0.1-alpha.1`) before graduating to
stable releases.

### Entering alpha prerelease mode

```bash
bunx changeset pre enter alpha
```

This creates `.changeset/pre.json`. While prerelease mode is active:

- `bun run version-packages` produces `*-alpha.<n>` versions and increments the
  alpha counter on each release.
- `bunx changeset publish` automatically publishes packages to npm under the
  `alpha` dist-tag so `latest` is not overwritten.

### Graduating to stable releases

When the packages are ready for a stable release:

```bash
bunx changeset pre exit
```

Commit the updated `.changeset/pre.json` removal (or let the next
`version-packages` run graduate versions to standard semver).

---

## 3. Dependency alignment rules

Because Vepr is a monorepo containing multiple interconnected packages, strict
dependency alignment is required to ensure clean package resolution both locally
and on the npm registry.

### Rule 1: never use `workspace:*` in published packages

Packages under `packages/` that are published to the npm registry must specify
exact semver versions matching the workspace version (for example, `"0.0.1"` or
`"0.0.1-alpha.0"`).

<!-- prettier-ignore -->
> [!NOTE]
> `workspace:*` is permitted in applications (`apps/*`) and template projects
> that are not published as standalone npm libraries.

### Rule 2: keep internal `@vepr/*` dependencies aligned

All packages in the monorepo must reference identical versions of internal
`@vepr/*` packages. For example, if `@vepr/orm` is version `0.0.1-alpha.0`,
every package depending on `@vepr/orm` must specify `"0.0.1-alpha.0"`.

**What happens if versions diverge?**
If a workspace package requests an older version (for example, `"0.0.0"`), Bun
cannot resolve it to the local workspace (`"0.0.1"`). It attempts to download
the older version from npm while simultaneously linking the local workspace
package for other dependencies, or fails resolution with `404` for unpublished
packages.

---

## 4. Automated CI/CD release pipeline (`.github/workflows/release.yml`)

Releases are automated via `.github/workflows/release.yml` on every push to
`main` or manual `workflow_dispatch`:

```mermaid
sequenceDiagram
  autonumber
  participant Dev as Maintainer
  participant CI as release.yml
  participant GH as GitHub PR / Releases
  participant NPM as npm Registry

  Dev->>GH: Push .changeset/*.md to main
  CI->>CI: bun install (with retry)
  alt Pending changesets exist
    CI->>CI: bun run version-packages
    CI->>GH: Push branch changeset-release/main & open/update PR
    Dev->>GH: Review & merge "chore: version packages" PR
  else No pending changesets on main
    CI->>CI: bun run build
    CI->>NPM: bunx changeset publish
    CI->>GH: git push origin --tags & gh release create
  end
```

### Phase 1: Version Packages Pull Request

When `.changeset/*.md` files (other than `README.md`) exist on `main`:

1. Sets up Bun (`1.4.2`) and Node.js (`24`) with `registry-url: https://registry.npmjs.org`.
2. Runs `bun install` (up to 3 attempts).
3. Runs `bun run version-packages` with `GITHUB_TOKEN` so `@changesets/changelog-github` resolves PR and author metadata.
4. Commits the bumped manifests and changelogs to `changeset-release/main` and opens (or updates) the `chore: version packages` pull request against `main`.

### Phase 2: Build, Publish, and GitHub Releases

Once the `chore: version packages` PR is merged into `main` (no pending `.changeset/*.md` files remain):

1. Runs `bun run build` (`bun run build:packages`) to compile all packages to `dist/`.
2. Runs `bunx changeset publish` using `NPM_TOKEN` / `NODE_AUTH_TOKEN` (requires an npm token configured to bypass interactive 2FA, or npm Trusted Publishing via OIDC).
3. Pushes newly created Git tags (`git push origin --tags`).
4. Creates a GitHub Release with generated notes (`gh release create "$TAG" --title "$TAG" --generate-notes`) for each newly created tag.

<!-- prettier-ignore -->
> [!IMPORTANT]
> Repository settings under **Settings → Actions → General → Workflow permissions** must allow GitHub Actions to create and approve pull requests so `release.yml` can open the `chore: version packages` PR.

---

## 5. Troubleshooting common release failures

### Issue: `Please create a GitHub personal access token ... add it as the GITHUB_TOKEN environment variable`

- **Cause:** `@changesets/changelog-github` requires `GITHUB_TOKEN` when running `changeset version` locally.
- **Solution:** Run `GITHUB_TOKEN=$(gh auth token) bun run version-packages` (after `gh auth login`).

### Issue: `bun install` fails with `404` or `No version matching ...` for a `@vepr/*` package

- **Cause:** An internal `@vepr/*` dependency range in `package.json` does not match the version declared by that package in the workspace.
- **Solution:** Align all internal `@vepr/*` dependency versions across `packages/`, `apps/`, and `templates/`, then run `bun install` to refresh `bun.lock`.

### Issue: `Your organization does not allow GitHub Actions to create or approve pull requests`

- **Cause:** Organization or repository Actions permissions block `GITHUB_TOKEN` from opening pull requests.
- **Solution:** Enable **Allow GitHub Actions to create and approve pull requests** in GitHub organization/repository **Settings → Actions → General**.
