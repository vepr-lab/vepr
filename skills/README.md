# Vepr Agent Skill

This directory contains the public [Agent Skill](https://agentskills.io) for the
`@vepr/*` framework ecosystem, packaged as a single skill (`vepr`) with modular
reference guides under `vepr/references/`.

## Structure

- [`vepr/SKILL.md`](./vepr/SKILL.md) - Ecosystem package map, Clean Architecture
  conventions, `lib/vepr.ts` composition root, and verification commands.
- [`vepr/references/`](./vepr/references/) - Detailed package guides loaded on
  demand:
  - [`core.md`](./vepr/references/core.md) - `@vepr/core` & `@vepr/core/cli`
  - [`orm.md`](./vepr/references/orm.md) - `@vepr/orm` & polymorphic traits
  - [`auth.md`](./vepr/references/auth.md) - `@vepr/auth`
  - [`rbac.md`](./vepr/references/rbac.md) - `@vepr/rbac`
  - [`cache-queue.md`](./vepr/references/cache-queue.md) - `@vepr/cache-redis`,
    `@vepr/queue-database`, `@vepr/queue-redis`
  - [`modules.md`](./vepr/references/modules.md) - `@vepr/intl`, `@vepr/mail`,
    `@vepr/settings`, `@vepr/storage`
  - [`ui-scaffolding.md`](./vepr/references/ui-scaffolding.md) - `@vepr/ui` &
    `create-vepr`

## Installing the skill

Install the unified `vepr` skill with the Skills CLI:

```bash
npx skills add vepr-lab/vepr
```

Or copy `skills/vepr/` into your project's `.agents/skills/vepr/` (or
`.claude/skills/vepr/`) directory.
