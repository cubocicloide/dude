---
name: promote-stable
description: Promote a published candidate version (next channel) of a monorepo package to the stable channel (latest)
allowed-tools: 'Bash(git *), Bash(make *), Bash(pnpm *), Bash(npm *)'
---

# Skill: promote-stable

Use this skill when asked to promote a released package version to **stable** —
i.e. move the `latest` dist-tag on npmjs.com so that `dude init` /
`dude upgrade` start resolving that version by default.

## Background — the two release channels

Every publish (CI via changesets, or `make release`) lands on the **`next`**
dist-tag: the _candidate_ channel. Consumers only get it explicitly
(`dude init --next`, `dude upgrade --next`, `npm i pkg@next`).

The **`latest`** dist-tag is the _stable_ channel — what everything resolves by
default. It only moves when a maintainer runs this promotion flow, after the
candidate has been verified in real use.

Promotion is **per-package** and **independent**: promoting the stack does not
promote the CLI, and vice versa.

---

## Step 0 — Prerequisites, and who runs the promotion

Promotion writes npm dist-tags, so it needs publish rights on the
**`@cubocicloide`** scope — normally the maintainer's own `npm login`.
`NPM_TOKEN` in the repo-root `.env` is an optional override; write-capable npm
tokens expire, and the targets detect an invalid one and fall back to
`npm login` with a warning.

**npm requires 2FA on every dist-tag write.** npm opens the browser to confirm,
or takes a code from the authenticator app (`OTP=<code>`). An agent has no
interactive terminal, so `npm dist-tag add` fails with `EOTP`. Therefore:

- **You (the agent) do Steps 1, 2 and 4** — they only read the public registry
  (`make dist-tags` needs no auth).
- **The maintainer runs Step 3 in their own terminal.** Give them the exact
  command. In Claude Code they can also prefix it with `!` so you can see the
  output. Never ask for an OTP in chat: codes expire in about 30 seconds. Never
  suggest npm recovery codes either: they are single-use account-recovery
  codes, not OTPs.

## Step 1 — Identify the candidate

```bash
make dist-tags
```

This lists the channels of every publishable package. The version under `next`
is the promotion candidate; `latest` is what users currently get. If the
package the user named has no `next` tag, ask for an explicit `VERSION=`.

## Step 2 — Verify the candidate before promoting

Never promote a version that has not been exercised. Minimum bar — scaffold
**from the registry** (not from the workspace: inside the repo clone the
workspace scan would shadow the published package) and run the quality gates:

```bash
cd "$(mktemp -d)"
dude init my-check --stack react-fastapi --next --yes
cd my-check && pnpm install
dude lint
dude up && dude test && dude down
```

For the CLI or launcher, the equivalent is installing `@next` globally or via
npx and running the smoke flows. If the user states the version has already
been verified (e.g. it has been in use on their machines), trust that and say
so in your summary.

## Step 3 — Promote (the maintainer runs this)

```bash
# Every package whose `next` is strictly newer than `latest` — the usual case
# after a release, since a release bumps several packages at once:
make promote-all

# One package, whatever `next` currently points to:
make promote PKG=stack-react-fastapi

# A specific version (e.g. re-promote an older one as a rollback):
make promote PKG=stack-react-fastapi VERSION=12.1.0

# Any of them with a code from the authenticator app instead of the browser:
make promote-all OTP=123456
```

`PKG` is the short package name (`dude`, `dude-launcher`, `stack-react-fastapi`,
…) or a full scoped name. `promote-all` lists what it will move before doing
it, skips anything whose `next` is not newer (it can never roll `latest` back),
and stops at the first failure. Re-running it is safe: packages already
promoted are skipped. Promote the CLI and the stacks in the same round. A stack
pins the exact CLI version it was released with, so a stable stack whose CLI is
still on `next` installs two copies of the CLI.

## Step 4 — Verify the channels

```bash
make dist-tags
```

`latest` must now point at the promoted version. Report the before/after
versions to the user.

---

## Rollback

Promotion is just a tag move, so rollback is the same operation pointed at the
previous version:

```bash
make promote PKG=stack-react-fastapi VERSION=<previous-stable>
```

## Notes

- A **brand-new package**: npm sets `latest` on a package's very first publish,
  whatever `--tag` says. With trusted publishing, that first publish is
  usually a manual name-reserving placeholder (see "Adding a new stack" in
  `.claude/rules/001-monorepo-layout.md`), so `latest` points at the
  placeholder until the first real version is promoted. After promoting it,
  deprecate the placeholder:
  `npm deprecate <pkg>@0.0.0-reserved "Placeholder: use <version> or later"`.
  This is also a registry write needing 2FA, so the maintainer runs it.
- Promotion never republishes anything: the tarball on the registry is
  immutable; only the dist-tag pointer moves.
- Recording releases is a separate flow — see the `release` skill.
