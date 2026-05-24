# branch-checker

A simple CLI tool that checks drift across environments:

- **Development**: `master` (or `main`)
- **QA**: `qa`
- **Production**: latest **release tag** (e.g. `v1.2.3`)

It compares **development ↔ QA**, and **QA ↔ production**, across multiple GitHub repositories.

## What does it do?

- Compares **development → QA** (`--head` → `--base`)
- Compares **QA → production** (`--base` → latest release tag)
- Displays last commit and release dates
- Suggests the next action to take for each repository

## Quick Start

Run directly with `npx`:

```bash
npx @arieldrio/branch-checker --token=GITHUB_TOKEN
```

## Requirements

- A `repos.json` file in the root directory with this structure:

```json
[
  { "owner": "your-org", "repo": "repo-a" },
  { "owner": "your-org", "repo": "repo-b" }
]
```

- A GitHub token (PAT), either passed via the `--token` flag or set in a `.env` file as `GITHUB_TOKEN`.
  - For public repos, minimal scopes are usually sufficient (e.g. `public_repo`).
  - For private repos, you’ll need access to those repos.

## Usage

```bash
npx @arieldrio/branch-checker --token=ghp_your_token
```

## CLI Flags

| Flag | Description | Default |
|---|---|---|
| `--token` | GitHub personal access token | Required (or via `.env`) |
| `--mode` | Which comparison to run: `dev-qa`, `qa-prod`, or `both` | `both` |
| `--head` | Development branch name (e.g. `master` or `main`) | `main` |
| `--base` | QA branch name (often `qa`) | `qa` |
| `--commits` | Include commit list and compare URL per comparison in console output | off |

### `--mode`

Run only the comparison you care about to speed up the check:

```bash
# Only head → base
npx @arieldrio/branch-checker --token=ghp_your_token --mode=dev-qa --head=main --base=qa

# Only base → prod
npx @arieldrio/branch-checker --token=ghp_your_token --mode=qa-prod --base=qa

# Both (default)
npx @arieldrio/branch-checker --token=ghp_your_token --mode=both --head=main --base=qa
```

### `--commits`

When set, each comparison block will include the individual commits driving the difference and a clickable link to the GitHub compare view:

```bash
npx @arieldrio/branch-checker --token=ghp_your_token --commits
```

Example output with `--commits`:

```
📘 softphone:
  main → qa: ⚠️ divergent — main is 2 ahead / 1 behind qa — last commit dates: main: 4/20/2026, qa: 4/18/2026
      • a1b2c3d Add retry logic (Jane Smith)
      • d4e5f6g Update event schema validation (John Doe)
    🔗 https://github.com/ArielDelRio/softphone/compare/qa...main
  qa → prod: 📦 qa is 3 commits ahead of production (v0.1.0) — last prod release: 4/1/2026
      • h7i8j9k Fix null pointer (Jane Smith)
      • l0m1n2o Bump dependencies (John Doe)
      • p3q4r5s Update logging format (Jane Smith)
    🔗 https://github.com/ArielDelRio/softphone/compare/v0.1.0...qa
📌 Action: Resolve divergence
```

Example output without `--commits` (default):

```
📘 softphone:
  main → qa: ✅ up to date — last commit dates: main: 5/16/2026, qa: 5/16/2026
  qa → prod: 📦 qa is 2 commits ahead of production (v0.0.1) — last prod release: 5/10/2026
📌 Action: Ready to release


📘 chat:
  main → qa: 🔄 main is 0 ahead / 3 behind qa — last commit dates: main: 5/18/2026, qa: 5/20/2026
  qa → prod: ✅ qa is up to date with production (v0.0.2) — last prod release: 5/12/2026
📌 Action: Merge QA into main
```

## CSV Output

Set the `OUTPUT_FORMAT` environment variable to `csv` to write a report file instead of printing to the console.

```bash
OUTPUT_FORMAT=csv npx @arieldrio/branch-checker --token=ghp_your_token
```

Or add it to your `.env` file:

```
OUTPUT_FORMAT=csv
```

The report is written to `output/branch-report-YYYY-MM-DD.csv` in the project root. Each repository produces a comparison row followed by individual commit rows aligned under the `commits` column.

### Columns

| Column | Description |
|---|---|
| `repo_name` | Repository name |
| `state_of_comparison` | Comparison direction and state (e.g. `main→qa: divergent`, `qa→prod: up to date (v1.0.35)`) |
| `commit_comparison` | Commits ahead/behind (e.g. `3 ahead / 2 behind`) |
| `commit_details` | Last commit or release dates |
| `action` | Recommended action (populated on the relevant comparison row) |
| `compare_url` | Clickable GitHub compare URL for the comparison |
| `commits` | Commit SHA + message (one commit per row, aligned to this column) |
| `commit_author` | Author of the commit, extracted from commit metadata |
| `task_id` | Ticket ID extracted from the commit message (e.g. `ABC-2213` from `feature/ABC-2213/...`) |
| `change_type` | Type of change extracted from the branch name prefix (e.g. `feature`, `fix`, `chore`, `hotfix`) |

### Example CSV

```
repo_name,state_of_comparison,commit_comparison,commit_details,action,compare_url,commits,commit_author,task_id,change_type
softphone,main→qa: divergent,2 ahead / 0 behind,"main: 4/20/2026, qa: 4/18/2026",Resolve divergence,https://github.com/ArielDelRio/softphone/compare/qa...main,,,,
,,,,,,a1b2c3d Merge PR from feature/ABC-2213/report-details,Jane Smith,ABC-2213,feature
,,,,,,d4e5f6g chore/ABC-2198/update-dependencies,John Doe,ABC-2198,chore
softphone,qa→prod: qa ahead (v0.1.0),1 ahead,last prod release: 4/1/2026,,https://github.com/ArielDelRio/softphone/compare/v0.1.0...qa,,,,
,,,,,,h7i8j9k fix/ABC-2201/null-pointer-order-service,Jane Smith,ABC-2201,fix
```
