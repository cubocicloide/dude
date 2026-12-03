---
paths:
  - "**"
---

# Monorepo layout and naming conventions

## Package names

| Directory                 | npm name                            | Role        |
| ------------------------- | ----------------------------------- | ----------- |
| `packages/dude/`          | `@cubocicloide/dude`                | CLI runtime |
| `packages/dude-launcher/` | `@cubocicloide/dude-launcher`       | Global shim |
| `stacks/react-fastapi/`   | `@cubocicloide/stack-react-fastapi` | Stack plugin|
| `stacks/react-django/`    | `@cubocicloide/stack-react-django`  | Stack plugin|
| `stacks/fastmcp/`         | `@cubocicloide/stack-fastmcp`       | Stack plugin|
| `stacks/react-native-firebase/`   | `@cubocicloide/stack-react-native-firebase` | Stack plugin|
| `stacks/tauri/`           | `@cubocicloide/stack-tauri`         | Stack plugin|
| `stacks/frappe/`          | `@cubocicloide/stack-frappe`        | Stack plugin|

## Adding a new stack

1. Create `stacks/<stack-name>/` mirroring the `react-fastapi` structure.
2. Register it in `packages/dude/registry.json` (name → npm package mapping).
3. Export the stack contract from `stacks/<stack-name>/src/index.ts`.
4. The `stacks/*` glob in `pnpm-workspace.yaml` picks it up automatically.
5. Add a build entry in `turbo.json` if non-standard.
6. Give its `package.json` the same `repository` block as the other packages
   (`url` = this repository, `directory` = the package path) — provenance fails
   without it.
7. Publishing is OIDC-only (npm trusted publishing): a package with no Trusted
   Publisher on npmjs.com cannot be published by CI. The Trusted Publisher form
   lives in the package's own settings, so a brand-new package must exist on
   npm first. The maintainer bootstraps it **before merging the Release PR that
   would first publish it**:
   1. Reserve the name with a placeholder, from an empty directory and their
      own `npm login`: a `package.json` holding only `name`,
      `version: "0.0.0-reserved"`, a `description` and the `repository` block,
      then `npm publish --access public --tag reserved`. npm still points
      `latest` at this placeholder, because it always tags a package's first
      publish.
   2. On npmjs.com, add the package's Trusted Publisher: `cubocicloide` /
      `dude` / `release.yml`, with **"Allow npm publish"** ticked. Without the
      tick, publishes only reach staging.
   3. Merge the Release PR within 2 days, or the new Trusted Publisher expires.
   4. After verifying, `make promote-all` moves `latest` to the real version.
      Then deprecate the placeholder:
      `npm deprecate <pkg>@0.0.0-reserved "Placeholder: use <version> or later"`.

## Directory rules

- Source lives in `src/`; compiled output lives in `dist/` — never edit `dist/`.
- Templates live under `templates/` as overlays: `base/`, `postgres/`, `celery/`, `celerybeat/`.
- Test scaffolds land in `private/examples/` — this path is gitignored.
- Changesets live in `.changeset/` — commit them alongside the source change.

## TypeScript conventions

- ESM only (`"type": "module"` in all `package.json`).
- `tsconfig.base.json` at root; each package extends it.
- Strict mode enabled.
