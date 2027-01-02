---
name: security-scan
description: Run the full security scan (bandit + semgrep + trivy-fs + trivy-image), triage new findings, fix HIGH/CRITICAL in-repo issues in parallel branches, open issues for what cannot be fixed yet, record the rest in the baseline, and open one PR.
disable-model-invocation: false
allowed-tools: "Bash(git *) Bash(dude *) Bash(docker *) Bash(find *) Bash(cat *) Bash(mkdir *) Bash(rm *) Read Write Bash(gh issue view *) Bash(gh issue list *) Bash(gh issue create *) Bash(gh label list *) Bash(gh pr view *) Bash(gh pr list *) Bash(gh pr create *) Bash(glab issue view *) Bash(glab issue list *) Bash(glab issue create *) Bash(glab label list *) Bash(glab mr view *) Bash(glab mr list *) Bash(glab mr create *) mcp__atlassian__createJiraIssue mcp__atlassian__searchJiraIssuesUsingJql mcp__atlassian__atlassianUserInfo mcp__atlassian__getAccessibleAtlassianResources mcp__atlassian__createPullRequest PushNotification"
---

# Security Scan

Runs `dude security scan`, triages new findings, fixes HIGH/CRITICAL in-repo
issues via parallel agents in isolated git worktrees, consolidates into one
branch, opens issues for what cannot be fixed yet, records what is left in the
baseline with `dude security accept` on that same branch, and opens one PR.

---

## Step 0 — Autodiscovery

### Project root

Locate `dude.json` by searching from the current working directory upward:

```bash
find . -maxdepth 3 -name "dude.json" | head -1
```

If not found, report: _"No dude.json found — are you inside a dude project?"_ and stop.
Set `PROJECT_ROOT` to the directory containing `dude.json`.

### Docker

```bash
docker info > /dev/null 2>&1 && echo "ok" || echo "not running"
```

If Docker is not running, report: _"Docker is required (trivy, semgrep). Start Docker and retry."_ and stop.

### Base branch, host and issues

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

The user may not want issues: then a finding that cannot be fixed yet is accepted,
with the reason in the baseline.

---

## Step 1 — Run the scan

From `PROJECT_ROOT`, on `<base>`, clean and up to date:

```bash
dude security scan
```

Classifies findings into **new / known / resolved** and writes to
`private/sast-reports/latest/`:
- `findings.new.json` — the new ones, which are what this skill works on
- `findings.json` — every finding, known ones included
- `summary.md`

Exit code 1 means that there are new findings at HIGH or above. Exit code 2 means
that a scanner could not run: that is not a clean result — report which one and stop.

Show `summary.md` to the user.

---

## Step 2 — Triage new findings

Read `findings.new.json` and the code each finding is about, and classify each:

| Class | Criteria |
|-------|----------|
| **fixable** | HIGH or CRITICAL, source under `airflow/dags/` or `airflow/plugins/` (not a dependency CVE), fix is actionable |
| **issue** | HIGH or CRITICAL, dependency CVE, infra issue or unclear fix — `/fix-issues` takes it from there |
| **accept** | LOW or MEDIUM, or false positive — always with the reason |

Present the triage table:

| # | Fingerprint | Tool | Severity | File | Title | Action | Why |
|---|-------------|------|----------|------|-------|--------|-----|
| … | … | … | … | … | … | fixable / issue / accept | … |

Ask: _"Does this triage look right? Adjust any action before I proceed."_

Wait for confirmation. If nothing is new, say so and stop.
If there are no **fixable** findings, skip Steps 3–5: create the branch
`security/baseline-<YYYYMMDD>` from `origin/<base>` and go to Step 6.

---

## Step 3 — Fix agents (parallel, one per fixable finding)

### Branch naming

Each fixable finding gets its own branch:

```
security/fix-<fingerprint>
```

where `<fingerprint>` is the first 8 characters of the finding's fingerprint field.

### Launch parallel agents

Launch one **sub-agent per fixable finding in the same message** (so they run in parallel), each with `isolation: "worktree"`.

Prompt template for each agent:

> You are fixing a security finding in an isolated git worktree.
>
> **Project root**: `<PROJECT_ROOT>`
> **Base branch**: `<base>`
> **Your branch**: `security/fix-<fingerprint>`
>
> **Finding**:
> - Tool: `<tool>`
> - Rule: `<rule_id>`
> - Severity: `<severity>`
> - File: `<file>` line `<line>`
> - Message: `<message>`
>
> **Instructions**:
> 1. `git fetch origin && git checkout -b security/fix-<fingerprint> origin/<base>`
> 2. Read the affected file at the reported line.
> 3. Apply the minimal correct fix that resolves the finding without breaking surrounding logic.
> 4. If the fix is not safe or the root cause is unclear, output `CANNOT_FIX: <reason>` and stop.
> 5. `git add <the files you changed>`, by name.
> 6. `git commit -m "fix(security): <rule_id> in <file>"`. Do not push.
> 7. Output `FIXED: security/fix-<fingerprint> — <one-line description of the fix>`

Wait for **all agents** to finish before proceeding.

Collect results:
- `FIXED: <branch>` → add to **fixed** list
- `CANNOT_FIX: <reason>` → reclassify that finding as **issue**

---

## Step 4 — Consolidation

If only one branch was fixed, use it directly as the source branch (skip merge step).
If git says a worktree holds it, remove that worktree first (`git worktree remove <path>`;
the commits stay on the branch).

If two or more branches were fixed:

```bash
git fetch origin
git checkout -b security/fix-<YYYYMMDD> origin/<base>

git merge --no-ff security/fix-<fp1>
git merge --no-ff security/fix-<fp2>
# … one per fixed branch
```

If any merge produces a conflict:
- Report which branch caused it and the conflicting files.
- Stop — do **not** force-push or discard.
- Ask the user how to proceed.

---

## Step 5 — Tests

On the source branch:

```bash
dude lint
dude test
dude security scan
```

If lint or tests fail, report the output and stop — do **not** go on to a PR.

The scan must no longer list the findings that were fixed. One that is still in
`findings.new.json` is **not** fixed: go back to it, or reclassify it with the user,
before Step 7 — the baseline would otherwise take it in.

---

## Step 6 — Create issues (issue findings)

For each **issue** finding:

1. Look for an open issue about the same `<tool> <rule_id>`: `gh issue list --search`,
   `glab issue list --search`, or in Jira
   `project = <KEY> AND statusCategory != Done AND summary ~ "<tool> <rule_id>"`.
   If one exists, skip and note it.

2. Create one (`gh issue create`, `glab issue create`, or `createJiraIssue` as a Bug):
   - **Title**: `[security] <tool>: <short title> (<severity>)`
   - **Description** — `verify-security-fixes` reads the `Rule` and `Fingerprint` lines:
     ```
     ## Finding

     - **Tool**: <tool>
     - **Rule**: <rule_id>
     - **Severity**: <severity>
     - **File**: <file> (line <line>)
     - **Fingerprint**: <fingerprint>

     ## Description
     <message>

     ## Why not fixed inline
     <reason: dependency CVE / infrastructure / unclear root cause>

     ## Suggested remediation
     <package to update, advisory link, or mitigation>

     ## References
     - Scan timestamp: <timestamp from findings.json>
     ```
   - **Labels**: `security`, which `/fix-issues` uses to pick the agent, and those of
     `<severity-lowercase>` and `<tool>` that the tracker has. If `security` does not
     exist, ask to create it.
   - **Priority** (Jira): CRITICAL → Blocker, HIGH → High

On a public repository an issue tells everyone about the flaw: ask before opening one
about our own code.

---

## Step 7 — Record the rest in the baseline

On the source branch, and only now that the fixed findings are gone: this command
scans again and takes in **everything** it finds.

```bash
dude security accept
```

Read the diff of `security/baseline.json`: the new entries must be exactly the
**accept** and **issue** findings. If anything else is there, `git checkout
security/baseline.json` and go back to triage.

Then write in the `notes` of each new entry why it was accepted, or its issue (`#52`,
`PROJ-52`). Later scans keep the notes. This is the one field to edit by hand.

```bash
git add security/baseline.json
git commit -m "chore(security): record accepted findings in the baseline"
```

---

## Step 8 — Push and open the PR

```bash
git push -u origin <source-branch>
```

Create the pull request (`gh pr create`, `glab mr create`, or the `createPullRequest`
MCP tool on Bitbucket):
- **Title**: `[security] Fix <n> HIGH/CRITICAL finding(s) from scan <YYYY-MM-DD>`, or
  `[security] Record accepted findings from scan <YYYY-MM-DD>` if nothing was fixed
- **Source branch**: `<source-branch>`
- **Destination branch**: `<base>`
- **Description**:
  ```
  ## Security fixes

  Fixes from `dude security scan` run on <date>.

  | Fingerprint | Tool | Severity | File | Fix summary |
  |-------------|------|----------|------|-------------|
  | <fp> | <tool> | <severity> | <file> | <one-line> |

  ## Baseline
  | Fingerprint | Severity | File | Why accepted, or its issue |
  |-------------|----------|------|----------------------------|
  | <fp> | <severity> | <file> | <reason or issue> |

  ## Testing
  - `dude test`: ✓
  - `dude security scan`: the fixed findings are gone
  ```

---

## Step 9 — Summary report

```
Security scan complete
══════════════════════════════════════════════════
Fixed in-repo:       <n> findings
Issues:              <n> created, <n> already existed
Accepted:            <n> findings, each with its reason in the baseline
Resolved:            <n> findings no longer present
Pull request:        <PR URL>
──────────────────────────────────────────────────
Next steps:
  • Review and merge the PR above
  • When an issue's finding is fixed: /verify-security-fixes <issue>
```

---

## Notes

- Docker must be running — trivy and semgrep run in containers.
- Nothing is pushed before Step 8, and nothing is ever pushed to the base branch.
- Adapter scope can be narrowed: `dude security scan --only bandit` if a full scan is too slow.
- Each fix agent runs in its own git worktree (`isolation: "worktree"`) — git operations never conflict between agents.
- `security/baseline.json` is **not** touched by fix agents — it is updated only in Step 7, on the consolidated branch.
