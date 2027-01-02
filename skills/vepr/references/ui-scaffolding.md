# UI & Project Scaffolding

# Vepr UI Guide (`@vepr/ui`)

`@vepr/ui` provides framework-agnostic React UI components, Tailwind CSS v4 design tokens, hooks, and utilities.

---

## 1. Styling Setup (`@vepr/ui/globals.css`)

Import `@vepr/ui/globals.css` in your application's root CSS file (for example `app/globals.css`) to load the shared Tailwind CSS v4 theme tokens:

```css
@import "tailwindcss";
@import "@vepr/ui/globals.css";
```

---

## 2. Importing Components, Hooks & Utilities

Import components from the root barrel or individual subpaths:

```tsx
import { Button } from "@vepr/ui";
// or subpath imports:
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@vepr/ui/components/ui/card";
```

### Package exports

- `.` - root barrel re-exporting all UI components
- `./components/*` & `./components/ui/*` - individual UI components (`button`, `card`, `dialog`, `input`, `table`, `tabs`, `sidebar`, `chart`, `code-block`, etc.)
- `./hooks/*` - shared React hooks
- `./lib/*` - UI utilities
- `./globals.css` - Tailwind CSS v4 theme tokens and base styles

---

# Create Vepr Guide (`create-vepr`)

`create-vepr` is the official project scaffolding CLI built on `@vepr/core/cli`. It downloads starter templates directly from `gh:vepr-lab/vepr/templates/<template>` via `giget`, configures `package.json`, and installs dependencies with the active package manager (`bun`, `pnpm`, `yarn`, or `npm`).

---

## 1. Usage

```bash
# Interactive mode
bun create vepr my-app
# or
npx create-vepr my-app

# Non-interactive with explicit template and skipped install
npx create-vepr my-app --template=basic-next --no-install
```

---

## 2. Options

- `projectDir` (optional argument) - target directory for the new application (prompts interactively if omitted).
- `--template=basic-next` - starter template name from `vepr-lab/vepr/templates` (`basic-next` for Next.js, `base-hono` for Hono; defaults to `basic-next`).
- `--no-install` - skips running the package manager install step.

Before scaffolding, `create-vepr` checks npm for newer CLI versions with an interactive spinner and prompts whether to continue if an update is available.
