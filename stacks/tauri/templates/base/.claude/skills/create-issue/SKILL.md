---
name: create-issue
description: Create an issue in the project's tracker (GitHub, GitLab or Jira). Use whenever the user asks to create, open, log, or file an issue, ticket, or bug report.
disable-model-invocation: false
allowed-tools: "Bash(git *) Bash(gh issue view *) Bash(gh issue list *) Bash(gh issue create *) Bash(gh label list *) Bash(glab issue view *) Bash(glab issue list *) Bash(glab issue create *) Bash(glab label list *) mcp__atlassian__createJiraIssue mcp__atlassian__searchJiraIssuesUsingJql mcp__atlassian__getJiraIssue mcp__atlassian__lookupJiraAccountId mcp__atlassian__atlassianUserInfo mcp__atlassian__getAccessibleAtlassianResources Write Read"
---

# Create an issue

## Step 0 — Where the issues are

Read "Issues and pull requests" in the project's `CLAUDE.md`: the base branch, the
host of the pull requests, where the issues are, how each is reached. Where it says
nothing, or is not there:

- **Base branch** (`<base>` below): the repository's default branch —
  `git remote set-head origin --auto`, then `git symbolic-ref --short refs/remotes/origin/HEAD`.
- **Host**: the one in `git remote get-url origin`. GitHub: `gh`; GitLab: `glab`
  (its merge request is the pull request here); Bitbucket: the Atlassian MCP server,
  with the workspace and the repository taken from that address.
- **Issues**: on the same host; in Jira, through the Atlassian MCP server, when the
  ids given look like `PROJ-52` or the host is Bitbucket.

Ask only for what is still missing (a Jira project key, for instance), and offer to
write the answer in that section of `CLAUDE.md`, where every skill reads it. If the
CLI or the MCP server needed is not there or not signed in, say so and stop.

In Jira, resolve the reporter (`atlassianUserInfo` → account ID) and the site
(`getAccessibleAtlassianResources` → first site's URL) without asking.

## Git context

!`git branch --show-current`
!`git log --oneline -5`

---

## Step 1 — Determine issue type

Ask the user (or infer from context) whether this is a **Bug** or a **Task**.
If ambiguous, ask before proceeding.

---

## Step 2 — Build the issue fields

### BUG

Use when something is broken, incorrect, or behaving unexpectedly.

**Summary format**: `[<component>] <short description of the broken behaviour>`
- Component: `backend`, `frontend`, `e2e`, `deploy`, `security`, `pipeline`
- Max 72 characters. Active voice. No trailing period.
- Examples:
  - `[backend] User creation fails silently when DB connection times out`
  - `[frontend] Table does not refresh after approval action`

**Description template**:
```
## Summary
<One sentence describing what is wrong and the observable impact.>

## Steps to reproduce
1. <First step — be specific: URL, user role, data used>
2. <Second step>
3. <…>

## Expected behaviour
<What should happen.>

## Actual behaviour
<What happens instead. Include error messages, stack traces, or screenshots if available.>

## Environment
- Branch: <current git branch>
- Component: <backend / frontend / e2e / deploy>
- Relevant config: <env vars, feature flags, or settings involved if known>

## Root cause hypothesis
<If known or suspected: which file/function/service is likely responsible.
Reference specific files and line numbers if possible.>

## Suggested fix
<Concrete suggestion for the assignee:
- Which file(s) to look at
- What change is likely needed
- Any gotchas or related code to check
If unknown, write "Under investigation.">

## References
<Links to related issues, PRs, docs, or log output. Remove if empty.>
```

**Labels**: `bug` + component label (e.g. `backend`, `frontend`) + any of: `security`, `e2e`, `ux`, `performance`
**Priority** (Jira): infer from impact — Blocker if production is broken, High if a core flow is broken, Medium otherwise, Low for cosmetic issues.

---

### TASK

Use for planned work: new features, improvements, refactors, infrastructure, documentation.

**Summary format**: `[<component>] <imperative verb> <what>`
- Imperative verb: Add, Implement, Refactor, Update, Remove, Migrate, Document, Configure
- Examples:
  - `[backend] Add --reset flag to seed management command`
  - `[deploy] Migrate Helm chart values to support multi-environment secrets`
  - `[e2e] Add Cucumber scenario for group access approval flow`

**Description template**:
```
## Goal
<One or two sentences: what needs to be done and why it matters.>

## Background & context
<Why is this needed now? What triggered it?
Reference related issues, decisions, or constraints the assignee should know about.>

## Acceptance criteria
- [ ] <Specific, verifiable condition 1>
- [ ] <Specific, verifiable condition 2>
- [ ] <…>

## Technical approach (suggested)
<Concrete guidance for the assignee:
- Which files / modules to touch
- Recommended implementation pattern (reference existing code where applicable)
- Known constraints or risks
- Dependencies on other tasks or services
If speculative, mark clearly as "suggestion, not requirement.">

## Out of scope
<Explicit list of what this task does NOT cover, to prevent scope creep. Remove if not needed.>

## References
<Links to docs, related issues, ADRs, or PRs. Remove if empty.>
```

**Labels**: component label (e.g. `backend`, `frontend`) + type label: `feature`, `refactor`, `infra`, `docs`, `test`
**Priority** (Jira): High if blocking other work or sprint goal, Medium for planned work, Low for nice-to-have.

---

## Step 3 — Check for duplicates

Before creating, search the open issues for 3-4 key words of the summary:

- GitHub: `gh issue list --state open --search "<key words>"`
- GitLab: `glab issue list --search "<key words>"`
- Jira: `project = <PROJECT_KEY> AND statusCategory != Done AND summary ~ "<key words>"`

If a close match exists, show it to the user and ask whether to proceed with a new issue or link to the existing one.

## Step 4 — Create the issue

On GitHub and GitLab, use the labels the repository has (`gh label list`,
`glab label list`): leave out one that is missing, or ask before creating it. The
priority goes in the description when it matters, since these have no such field.

- GitHub: `gh issue create --title … --body-file … --label …`
- GitLab: `glab issue create --title … --description … --label …`
- Jira: the `createJiraIssue` MCP tool

## Step 5 — Confirm

After creation, show:
- Issue key or number, and URL
- Summary
- One-line recap: type, labels, and the priority if set
