<div align="center">

# RepoRelief

### Less upkeep. More shipping.

Turn repository maintenance into an evidence-based action plan.

[![CI](https://github.com/brunnojob/reporelief/actions/workflows/ci.yml/badge.svg)](https://github.com/brunnojob/reporelief/actions/workflows/ci.yml)
[![Pages](https://github.com/brunnojob/reporelief/actions/workflows/pages.yml/badge.svg)](https://github.com/brunnojob/reporelief/actions/workflows/pages.yml)
![Node](https://img.shields.io/badge/node-22%2B-c6fa73?style=flat-square)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Support](https://img.shields.io/badge/Buy_Me_a_Coffee-brunnodev-ffdd00?style=flat-square)](https://buymeacoffee.com/brunnodev)

[**Open the workbench**](https://brunnojob.github.io/reporelief/) · [Quick start](#quick-start) · [Contribute](CONTRIBUTING.md)

![Animated sample maintenance plan](docs/assets/demo.gif)

</div>

## The work everyone postpones

Documentation drifts. Tests get deferred. Legacy modules grow. Reviewing a change starts with reconstructing context.

RepoRelief turns visible repository signals into a prioritized queue with file-level evidence and a practical next step. Use the same dependency-free engine in your terminal or browser.

| Friction | What RepoRelief does |
| --- | --- |
| “I'll write the docs later” | Finds missing setup, usage and testing sections |
| “Where does this documentation link go?” | Resolves relative Markdown links and reports missing targets with source lines |
| “Did we rename or fork this?” | Flags placeholder GitHub URLs such as `your-username/your-repo`, and `package.json` URLs or workflow badges in the root README or CONTRIBUTING file that name another repository |
| “Does anyone still read this page?” | Lists Markdown files in `docs/` that no other page links to |
| “Does this snippet still work?” | Finds unclosed code blocks and invalid `json` examples in Markdown, with line numbers |
| “Are these years and versions still right?” | Finds copyright ranges that ended in an earlier year and install examples that name an old version |
| “Where should I add tests?” | Flags modules without matching test filenames |
| “Why is this clone so slow?” | Lists unusually large files, and files with mixed line endings when no rule prevents them |
| “Why is this diff noisy?” | Finds trailing whitespace and missing final newlines in text files |
| “Is this file finished?” | Lists empty files in `docs/` and `scripts/`, other than markers such as `.gitkeep` and `__init__.py` |
| “Why is this scratch folder committed?” | Flags tracked folders such as `tmp/`, `logs/`, `backup/` and `old/`, unless they hold only a marker file |
| “Why is this setting ignored?” | Finds duplicate keys in JSON files, with line numbers |
| “I'm afraid to touch this file” | Highlights large modules and suggests characterization tests |
| “Why did this fail silently?” | Finds empty `catch` blocks in JavaScript and TypeScript that neither handle the error nor say why it is ignored |
| “What do I review?” | Builds a change checklist and lists matching tests from a Git diff |
| “Checks only run on my machine” | Detects missing GitHub Actions workflows and gaps in declared npm scripts |
| “Can we reuse this?” | Detects a missing root license, or a `package.json` license that names another license than the license file next to it |

## Inspect a real finding before running anything

Browse the [tiny fixture repository](examples/neglected-repo/) and its [generated Markdown report](examples/maintenance-plan.md).

The fixture intentionally contains a broken link on line 4 of `examples/neglected-repo/docs/guide.md`:

```text
docs/guide.md:4: ./setup.md -> docs/setup.md
```

Fix it by restoring `examples/neglected-repo/docs/setup.md` or updating the link from the guide's directory.

```bash
node bin/reporelief.js examples/neglected-repo
```

Relative inline links, images, defined reference links and HTML `<img src="...">` image tags are checked against the local path inventory. Query strings and fragments are stripped for path lookup; URL-encoded filenames are decoded. Directories count as existing targets. `#anchor` links, in the same file or in another scanned Markdown file, are compared with GitHub-style heading slugs, HTML `id`/`name` values and `{#custom-id}` suffixes, ignoring case. External URLs, root-relative paths, HTML links, HTML comments and fenced/inline code examples are not validated. This is a bounded Markdown heuristic, not a full CommonMark parser. Excluded files and directories can appear missing; no instruction correctness is inferred.

Links without text (`[](url)`), without a URL (`[text]()`) or to a reserved example domain such as `https://example.com` are reported with their line (`docs.empty-link`). Images without alt text are accepted. Code blocks and inline code are skipped.

Inline code that names a file under `src/`, `scripts/`, `bin/`, `docs/` or `test/` (for example a `node` command on a script file) is reported as a low-priority finding with its line (`docs.stale-path`) when that path is not in the scanned inventory. Use single or double quotes around paths with spaces, as in `node "scripts/build site.js"`. Paths are read from the repository root; a directory counts as existing, and a `:line` suffix or closing punctuation is ignored. Globs, `<placeholders>`, `$variables`, absolute and `../` paths and URLs are skipped. Fenced and indented code blocks and HTML comments are not read, because they often show output or examples. Generated files that are not committed can appear missing; set the rule to `off` or add the path to `ignore` in `.reporeliefrc.json`.

Markdown files in a `docs/` or `doc/` folder are listed as a low-priority finding (`docs.orphan`) when no other scanned Markdown page links to them. Root-relative links, HTML links, links without the `.md` extension and links to the file's folder all count. README, index and summary pages, changelogs, licenses and community files are left out. Navigation files such as `mkdocs.yml` are not read, so turn the rule off if your site lists its pages there.

Code blocks that are never closed (`docs.fence`) and `json` blocks with a syntax error (`docs.json`) are reported with their line. Parts of an object or list and one value per line are accepted. The check skips a block when the first thing that is not JSON is a comment or `...`, and does not read blocks tagged `jsonc` or `json5`.

A copyright range such as `2021-2024` is a low-priority finding (`docs.copyright`) when it ended before the current year and nothing newer is in the same root license, notice or README file. Single years and `2021-present` are left alone. `docs.version` compares exact versions in Markdown with the scanned `package.json` files: `name@1.2.3` in install commands and CDN links, and static shields.io version badges in the README next to the `package.json`. Ranges, tags, changelogs and migration guides are skipped, and so are packages whose own version is a pre-release. Nothing is looked up online. Set either rule to `off` in `.reporeliefrc.json` to disable it.

If the root `.gitignore` exists, `files.gitignore` suggests missing entries for `.DS_Store`, `Thumbs.db`, `node_modules/` and `.env`. This low-priority check compares root names with simple patterns, including `*`, `?`, leading `/` or `**/`, and `!` exceptions. It does not evaluate all Git pattern syntax, nested ignore files or the tracking status of files.

Files above 5 MB are a low-priority finding (`files.large`). Set `maxFileSizeMB` in `.reporeliefrc.json` to change the limit. The CLI leaves out files that Git ignores or that `.gitattributes` tracks with Git LFS; the browser cannot check either. `files.line-endings` lists text files that contain both CRLF and LF endings, unless the root has a `.gitattributes` or an `.editorconfig`; endings that differ between files are not reported, and the contents of `.editorconfig` are not checked. When the repository already mixes endings or indentation and has neither root file, `files.formatting-config` points at the missing `.editorconfig` or `.gitattributes`, so a repository with consistent formatting stays quiet. `files.text-auto` notes a root `.gitattributes` without a `text=auto` or `eol=` rule, which leaves line endings as each platform wrote them. Both rules only run on a full audit, not on `--changed`. `files.indentation` flags source files that mix tabs and spaces within a file or across files of the same extension when no root `.editorconfig` exists; aligned block-comment lines (`*`) and generated paths are skipped. `files.trailing-whitespace` lists text files with spaces or tabs at the end of one or more lines, with the first matching line. `files.final-newline` lists non-empty text files that do not end with a newline. Both rules respect `ignore` and `severity` in `.reporeliefrc.json`; binary files are skipped by both the CLI and the Workbench. `files.scratch-dir` lists tracked folders named `tmp`, `temp`, `log`, `logs`, `backup`, `backups` or `old` at any depth, with the number of files in each and the largest folder first. A folder that holds only a marker file such as `.gitkeep` or `__init__.py` keeps an empty directory on purpose and is not listed, and the rule respects `ignore` and `severity` like the other file rules.

`files.shebang` reports scripts that are expected to be executable but do not start with a shebang line, with an interpreter suggestion for recognized extensions, and `files.script-crlf` reports executable scripts whose lines end in CRLF, because the carriage return breaks the shebang on Unix. A script counts as executable when `package.json` `bin` declares it, when it sits in a `bin/` folder, when it has a shell script extension, or when the CLI finds an execute bit; a file that already starts with `#!` is checked for CRLF endings too. Empty, generated and `node_modules` paths are skipped, and the checks use no file contents beyond the first line and line endings.

`ci.setup-version` reports `actions/setup-node`, `actions/setup-python` and `actions/setup-go` steps in `.github/workflows/` that set neither a version nor a version file, with the line of each step. It is a low-priority finding. A root `.python-version` file counts for `setup-python`, which reads it by default. The check follows indentation rather than parsing all YAML, so steps whose inputs use aliases or braces are not assessed, and it does not judge how exact a version is.

`ci.workflow-concurrency` reports `.github/workflows/*.yml` and `*.yaml` files triggered on `pull_request` that define no top-level `concurrency:` block (or per-job `concurrency:` on every job). It is a low-priority hint to help cancel outdated runs when new commits are pushed.

`community.broken-template` reports empty GitHub pull request or issue templates, `.github/ISSUE_TEMPLATE/*.md` files missing valid YAML frontmatter (`name` and `about`), `.github/ISSUE_TEMPLATE/*.yml` issue forms missing `name`, `description` or `body`, and `.github/ISSUE_TEMPLATE/config.yml` files missing both `blank_issues_enabled` and `contact_links`.

`files.json-duplicate-key` reports keys that are repeated in the same object of a `.json` file, with the line of each repeat and of the first one. `JSON.parse()` keeps only the last value without a warning. Comments and trailing commas, as in `tsconfig.json`, are accepted. Repeated `"//"` keys at the root of a `package.json` file and files with unclosed strings, comments, objects or lists are skipped.

`docs.placeholder` flags unfinished text such as “Lorem ipsum”, “TODO:”, “TBD” and “Coming soon” in README and docs Markdown. It skips comments, fenced blocks and inline code.

`files.lockfile-conflict` reports directories that contain two or more competing package-manager lockfiles (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `bun.lockb` or `bun.lock`). Competing lockfiles in the same directory can cause install drift across contributors and CI. Lockfiles in separate directories are allowed.

## Quick start

Requires Node.js 22 or later. Only changed-file reviews need Git.

After publication on npm, run `npx --yes reporelief` in a project directory.
The first download requires network access. The audit itself runs offline.
To try this checkout before publication, run `npm pack` here and then
`npx --offline --yes --package=/absolute/path/reporelief-1.2.0.tgz reporelief`
from the directory to scan. For checks before committing, see [Local Git hooks](#local-git-hooks).

Use `--format table` for a priority summary, `--format json` (or `--json`) for
automation, `--format sarif` for SARIF 2.1.0 dashboards, `--format html` for one
self-contained report file, or `--format markdown` for the default plan. Test matches use
filename and directory heuristics. RepoRelief never measures coverage.

Use `--format csv` for a spreadsheet or dashboard. The columns are
`severity,rule_id,file,line,message`. Each location gets a row with the rule
family and finding title. Missing paths or line numbers stay empty. The export prefixes formula-like
cells with an apostrophe so spreadsheet applications treat them as text.

SARIF maps high, medium and low findings to error, warning and note levels.
Each concrete file or line has its own result; repository-wide findings without
a real file remain in the report without a location (some dashboards may not
display those). Ambiguous normalized paths also remain locationless. Artifact
URIs are relative to the scanned directory, without its absolute local path.
Use the scan root as the source root in consuming tools.

The HTML report is one file with inline CSS and JavaScript. Search, severity filter pills and findings grouped by file work offline when the file is opened directly from disk (`file://`). It loads no fonts or scripts and makes no network requests; its content security policy blocks them. It contains the same paths and evidence as the JSON report, so review it before sharing.

`ci.action-version` lists steps in `.github/workflows/` that pin an old major version of a common `actions/*` action, such as `actions/checkout@v3`, with their line. The minimum versions are a fixed list of the first majors that do not need Node.js 12 or 16, so they are not always the latest. Commit hashes, branches and other actions are skipped, and nothing is looked up online.

For supplied valid `package.json` files, the audit flags missing or blank `scripts.test` and the default npm init test placeholder. Missing lint/build scripts are low-priority suggestions; not every project needs them. It also reports scripts that call `node <path>` or run a `./<path>` target when that relative path is missing from the scanned repository inventory (`ci.npm-script-path`); `node_modules`, flags, globs and shell variables are skipped. A `bin` (string or map), `main` or `module` field that points at a missing file is reported too (`ci.npm-entry-path`). Script names that run the identical command are reported as a low-priority duplicate (`ci.npm-duplicate-script`) so the leftover entry can be removed or replaced by a call to the surviving one. Paths resolve from the manifest's folder, and `main` may leave out `.js`, `.json` or `.node` or name a folder. An entry inside a folder the repository does not have at all is skipped when the package declares a `build`, `prepare`, `prepack` or `prepublishOnly` script, since that build usually writes it. A `package.json` without `engines.node` is a low-priority finding (`ci.node-version`) unless a non-empty `.nvmrc`, `.node-version` or a `.tool-versions` line naming `nodejs` or `node` is next to it, or a directory above it declares a version in any of these ways. Scripts are never executed, targets are only matched against the scanned inventory, and unreadable or invalid manifests are not assessed. Configure the rule families `ci.npm-test`, `ci.npm-lint`, `ci.npm-build`, `ci.npm-script-path`, `ci.npm-duplicate-script`, `ci.npm-entry-path` and `ci.node-version` to suit your repository.

Python projects get the same version check (`ci.python-version`, low priority). A project is a folder with a `requirements.txt`, or with a `pyproject.toml` that has a `[project]`, `[build-system]` or `[tool.poetry]` table; a `pyproject.toml` that only configures tools and a `requirements.txt` in a `docs` folder are not assessed. The version can come from `requires-python` or the Poetry `python` dependency in `pyproject.toml`, `python_requires` in `setup.cfg` or `setup.py`, a non-empty `.python-version` or a `.tool-versions` line naming `python`, next to the project or in a directory above it. These files are read as text and never executed.

When a `.env.example` exists, the audit lists environment variables that JavaScript, TypeScript or Python files read but the example does not name (`docs.env-example`). It reads `process.env.NAME`, `import.meta.env.NAME`, destructured `process.env`, `os.getenv('NAME')` and `os.environ['NAME']`, and compares each file with the nearest `.env.example` in its own or a parent directory. Tests, computed names, and variables that the system, a CI service or a runtime sets, such as `PATH`, `CI` and `NODE_ENV`, are left out. A commented-out key counts as documented. Only `.env.example` is opened: `.env`, `.env.local` and similar files are never read, and reports contain names, not values.

The audit suggests missing `CONTRIBUTING.md` and `CHANGELOG.md` if neither the root, `docs/` nor `.github/` contains that file (case-insensitive names). It also suggests missing `SECURITY.md` and `CODE_OF_CONDUCT.md` in the root or `.github/`. These are low-priority readiness hints based on the scanned repository, not a determination of project activity or documentation quality. Ignoring the canonical root filename suppresses its check; ignored alternatives do not count as present. Use `community.contributing`, `community.changelog`, `community.security` and `community.code-of-conduct` to configure severity individually.

It also suggests a pull request template (`community.pr-template`) and issue templates (`community.issue-template`) when GitHub would offer contributors none. A pull request template counts as `PULL_REQUEST_TEMPLATE.md` in the root, `docs/` or `.github/`, or as a `PULL_REQUEST_TEMPLATE/` folder there with a `.md` file in it. Issue templates count as a `.md`, `.yml` or `.yaml` file in `.github/ISSUE_TEMPLATE/` other than its `config.yml`, or as a legacy `ISSUE_TEMPLATE.md` in the root, `docs/` or `.github/`. Letter case does not matter, and the templates' contents are not checked.

With `--fail-on high|medium|low`, exit status 2 means at least one finding
met or exceeded the threshold. A successful scan otherwise exits 0.
Invalid arguments and scan errors exit 1.

`--score` adds a health score from 0 to 100 and a grade to the Markdown, table, HTML or
JSON report. It only counts the findings of this scan, so the same files and
configuration give the same score, apart from the copyright check, which also
depends on the current year:

- Start at 100. Each finding costs 15 points if it is high, 5 if it is medium and 1 if it is low.
- One rule family, such as `docs.link` or `debt`, costs 20 points at most.
- 90 or more is an A, 80 a B, 70 a C, 60 a D. Anything lower is an F.

The report lists the points lost for each rule. Severity changes and rules that
are off in `.reporeliefrc.json` count. The score sums up maintenance signals; it
does not measure code quality or test coverage.

`--min-score N` exits 2 when the score is below `N`. It works with every report
format and without `--score`.

`--summary-only` prints a single triage line with the 0–100 health score, grade
and finding counts by priority (or `{ score, counts }` when combined with `--json`).
It works with `--min-score`, `--fail-on`, `--only`, `--skip` and `--output`.

A review with `--changed BASE` compares the merge base with HEAD. It checks
links against the working tree, including links from unchanged pages.
Git rename suggestions use paths relative to the scan root and appear only
when the new path exists in the inventory. Review them before editing.
No files are rewritten.

```bash
git clone https://github.com/brunnojob/reporelief.git
cd reporelief
node bin/reporelief.js /path/to/your/project
```

```bash
# Structured output for your own tools
node bin/reporelief.js /path/to/project --json

# Show the health score, and fail below 80
node bin/reporelief.js /path/to/project --score --min-score 80

# Export SARIF findings for compatible tools
node bin/reporelief.js /path/to/project --format sarif --output maintenance.sarif

# Export findings for a spreadsheet
node bin/reporelief.js /path/to/project --format csv --output maintenance.csv

# Open a single-file HTML report with search and severity filters
node bin/reporelief.js /path/to/project --format html --output maintenance-report.html

# Save an actionable Markdown plan
node bin/reporelief.js /path/to/project > maintenance-plan.md

# Prepare a GitHub issue body for review
node bin/reporelief.js /path/to/project --init-checklist > checklist.md

# Print the plan and copy it, ready to paste into an issue or pull request
node bin/reporelief.js /path/to/project --copy

# Compare committed changes with a base revision (run inside the tool checkout)
node bin/reporelief.js /path/to/project --changed main

# Run only selected rule families
node bin/reporelief.js /path/to/project --only docs.link,debt

# Leave a noisy rule out of this audit
node bin/reporelief.js /path/to/project --skip docs.copyright
```

`--init-checklist` groups audit tasks by priority and sorts them within each group.
Each checkbox pairs evidence with a suggested next step. A clean audit prints nothing.
Review paths before sharing the output, for example with `gh issue create --body-file checklist.md`.
Use `--json` or `--changed` separately for the full report or a change review.

`--only RULE[,RULE...]` and `--skip RULE[,RULE...]` filter an audit by rule family, for example `docs.link` or `debt`. Both flags accept comma-separated names or can be repeated. Unknown rule names exit with status 1. Filters apply to findings, summaries, health scores, `--fail-on`, `--min-score`, checklists, `--watch`, and every report format. If both flags name the same rule, `--skip` wins. Neither flag can be combined with `--init` or `--fix-links`.

`--output FILE` saves the report as UTF-8 and creates missing parent directories. Use a new path for each report. The CLI prints the destination to stderr.

`--no-color` removes ANSI escape codes, such as ones in a scanned file name, from table, Markdown and checklist output. The same happens when `NO_COLOR` is set to a non-empty value or stdout is not a terminal. With `--watch` it also stops the screen from being cleared between audits. JSON, SARIF, HTML, CSV and `--fix-links` diffs are not changed.

`--copy` also puts the report on the clipboard, in the chosen format. It uses `pbcopy` on macOS, `clip` on Windows, and `wl-copy`, `xclip` or `xsel` on Linux. The report is still printed or saved as usual, and messages go to stderr. If no clipboard command works, the CLI says so and the exit status stays the same.

`--changed` uses `git diff BASE...HEAD`. It requires the base revision in the target repository and excludes uncommitted changes. A comparison against the current branch produces no changed files.

For a smaller audit, put the directory first and use `--only-changed [BASE]`:

```bash
# Check current contents of tracked files that differ from HEAD.
node bin/reporelief.js . --only-changed --json

# Check only the paths this branch changed since it diverged from main.
node bin/reporelief.js packages/web --only-changed main --fail-on high
```

With a base, Git selects paths from `BASE...HEAD`. The audit reads their current
working-tree contents, so edits to other paths stay out. Deleted files appear
in the change plan. A missing revision fails the command. Without Git or
outside a repository, the CLI warns and runs a full audit. These scoped
audits have the same link and inventory limits as `--diff-only` below.
Use `--changed BASE` instead to review unchanged callers of renamed pages.

Use `--diff-only` to read the working-tree contents of staged and unstaged
tracked changes. RepoRelief still indexes paths for link targets and test names.
It only checks an anchor or documented install version when the relevant target
text or package manifest is also scanned, and skips the repository-wide orphan
check. Outside Git, it prints a message and runs a full audit.

Use `--watch` while you edit. It audits the directory again after a file
changes, clears the terminal and prints a table, or Markdown with
`--format markdown`. Changes that come in quick succession cause one audit.
Built-in ignores such as `.git/` and `node_modules/`, and paths under `ignore` in
`.reporeliefrc.json`, `.reporeliefignore` or `--ignore`/`--exclude`, are not watched. With `--diff-only`, staging a file does not
start an audit; the next file change does. Stop with Ctrl+C.

```bash
node bin/reporelief.js /path/to/project --watch
```

The `docs.local-paths` rule flags personal absolute paths in documentation outside
Markdown fences and can be disabled through `severity` in `.reporeliefrc.json`.
`files.local-paths` reports the same kind of path in scripts, tests and configuration
files. Both rules match `/Users/<name>/`, `/home/<name>/` and `C:\Users\<name>\`, ignore
placeholders such as `/Users/username/` or `/home/user/`, and keep their own line in the
evidence. Review the matched snippets before sharing a report.

## Local Git hooks

Run the same offline audit at commit time without a global RepoRelief install,
CI service or API token. Use Node.js 22 or later and Git. The first download of a
published npm package needs network access; subsequent scans do not fetch
repository links or contact a service. Until publication, create a local
tarball with `npm pack` in the RepoRelief checkout, then set these variables in
the shell from which you commit (use Git Bash on Windows):

```sh
export REPORELIEF_PACKAGE="/absolute/path/to/reporelief-1.2.0.tgz"
export npm_config_offline=true
```

Leave `REPORELIEF_PACKAGE` unset to use the published package once it is
available. You can also set it to a specific reviewed npm version.

Each recipe reads the repository working tree, including unstaged changes, and
blocks a commit on findings of medium or high priority (`--fail-on medium`
returns status 2). Scan failures also block. Review existing findings and
choose a threshold that fits your repository. Use just the recipe for your
existing hook setup; preserve any other checks already in that hook.

### Plain Git

For a standard repository with no custom hook path, create
`.git/hooks/pre-commit` (or add the command to your existing hook):

```sh
#!/bin/sh
cd "$(git rev-parse --show-toplevel)" || exit 1
npx --yes --package="${REPORELIEF_PACKAGE:-reporelief}" reporelief . --format table --fail-on medium
```

On Unix or Git Bash, run `chmod +x .git/hooks/pre-commit`. Git hooks in
`.git/hooks` are local to that clone, so share the recipe with teammates.

### Husky

In a project that already uses Husky, add the command below to
`.husky/pre-commit` alongside existing checks:

```sh
npx --yes --package="${REPORELIEF_PACKAGE:-reporelief}" reporelief . --format table --fail-on medium
```

Husky invokes this hook from the project root. Make sure the shell that invokes
Git can see Node and npm.

### Lefthook

For an existing Lefthook project, add this command under the existing
`pre-commit.commands` mapping in `lefthook.yml`, or use this full configuration
if there isn't one:

```yaml
pre-commit:
  commands:
    reporelief:
      run: npx --yes --package="${REPORELIEF_PACKAGE:-reporelief}" reporelief . --format table --fail-on medium
```

Run `lefthook install` if the project's hooks haven't been installed yet.

## GitHub Action

For a report every Monday, copy the [weekly maintenance workflow](docs/weekly-audit.md).

The reusable audit action generates a maintenance report from a checkout. It reads
the same configuration as the CLI and scans without running project code. The
report is available as the `report` step output. This workflow saves it as an artifact.

```yaml
name: Repository maintenance audit
on: [pull_request, workflow_dispatch]
permissions:
  contents: read
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0
        with:
          persist-credentials: false
      - uses: brunnojob/reporelief@v1.2.0
        id: audit
        with:
          format: markdown
      - uses: actions/upload-artifact@b7c566a772e6b6bfb58ed0dc250532a479d7789f # v6.0.0
        if: ${{ !cancelled() && steps.audit.outputs.report != '' }}
        with:
          name: maintenance-plan
          path: ${{ steps.audit.outputs.report }}
```

Set `directory` to audit a subdirectory, or choose `json` or `sarif` for automation.
Optionally set `fail-on` to `high`, `medium`, or `low` to fail the audit step when a
finding meets or exceeds that priority. The report is still available in that case.
Review it for private paths and project details before sharing it externally.

## Project configuration

Put `.reporeliefrc.json` in the directory you scan. The CLI and browser use the existing defaults when it is absent. To use a different file in the CLI, pass `--config PATH` (relative to your working directory); this replaces the root config rather than merging with it. An explicitly requested missing file or an invalid config reports an error.

Run `node bin/reporelief.js /path/to/project --init` to write a starter `.reporeliefrc.json` that references the schema. Add `--force` to replace an existing regular config file. Use `--config PATH` to choose a different file in an existing directory.

```json
{
  "$schema": "https://raw.githubusercontent.com/brunnojob/reporelief/main/reporelief.schema.json",
  "ignore": ["**/generated/**", "fixtures/*.snap"],
  "testPatterns": [
    { "source": "packages/{package}/src/{path}.ts", "test": "packages/{package}/checks/{path}.case.ts" }
  ],
  "severity": { "docs.link": "high", "debt": "off" }
}
```

- **Ignore:** Match paths from the scan root with `/` separators. `*` and `?` stay within one segment; a whole `**` segment spans zero or more directories. Ignoring a directory excludes its descendants. Ignored files, links to ignored targets and ignored changes are omitted. Built-in scan limits and exclusions still apply.
- **Ignore without editing the config:** `--ignore PATTERN` adds a glob for one run; repeat it for more. `--exclude PATTERN` is an alias. A `.reporeliefignore` file in the scanned directory adds one glob per line: blank lines and lines starting with `#` are skipped, `\#` keeps a leading `#`, and a trailing `/`, as in `dist/`, is accepted. Both follow the `ignore` rules above, add to the patterns in `.reporeliefrc.json`, and are read by `--watch` before each audit. The browser workbench reads a selected folder's `.reporeliefignore` too. A pattern that is not repo-relative exits 1.
- **Test mappings:** Keep the default filename heuristics and add explicit pairs for source and test files. Both templates use `{path}` once and may use `{package}` once. In the example, `packages/shop/src/auth/user.ts` maps to `packages/shop/checks/auth/user.case.ts`, not another package’s test. A name match is not measured coverage.
- **File size:** `maxFileSizeMB` is the limit for `files.large`, 5 by default. One MB is 1,000,000 bytes.
- **Severity:** Run `node bin/reporelief.js --list-rules` (or its alias `--list-checks`; add `--format json` for JSON) to print every rule ID with its default severity and a one-line description. Set a rule family to `high`, `medium`, `low` or `off`. For example, `docs.link` covers all missing Markdown targets and `docs.anchor` covers links to missing headings. The [bundled schema](reporelief.schema.json) lists the supported rule names and offers editor completion. RepoRelief never fetches it during a scan.

<details>
<summary><strong>Explore an example finding</strong></summary>

```json
{
  "id": "docs.testing",
  "priority": "medium",
  "title": "Document testing",
  "evidence": ["README.md"],
  "action": "Add a testing section with commands verified by a maintainer."
}
```

Every finding provides a rule identifier, priority, evidence and a suggested action. The optional `--score` only adds up these findings; the breakdown is in [Quick start](#quick-start).

</details>

<details>
<summary><strong>Preview fixes for broken relative Markdown links</strong></summary>

    node bin/reporelief.js /path/to/your/project --fix-links
    node bin/reporelief.js /path/to/your/project --fix-links --write

The first command prints a unified diff. Review it before applying changes with the second command. The fixer looks for a uniquely closest path with the same name and reports ties or missing candidates on stderr. It preserves queries and fragments and follows repository ignore rules. Use it separately from report and checklist options.

</details>

<details>
<summary><strong>Preview safe hygiene fixes</strong></summary>

    node bin/reporelief.js /path/to/your/project --fix-safe
    node bin/reporelief.js /path/to/your/project --fix-safe --write

The first command prints a unified diff and writes nothing; `--dry-run` says so explicitly. With `--write` it appends the patterns `files.gitignore` lists as missing to the root `.gitignore`, and the final newline to each file `files.final-newline` reports, keeping CRLF where a file uses it. It never creates, deletes or rewrites content. The fixes come from the audit's own findings, so ignore rules and severity overrides apply, and a second run after `--write` has nothing left to change. A file that changed since the scan, or is not a regular UTF-8 file, is skipped and reported, with exit status 1. Use it separately from `--fix-links` and from report and checklist options.

</details>

<details>
<summary><strong>Use it in your GitHub Actions pipeline</strong></summary>

After checking out your project and setting up Node.js 22:

```yaml
- uses: actions/checkout@v4
  with:
    repository: brunnojob/reporelief
    path: .tools/reporelief
- name: Generate maintenance plan
  run: node .tools/reporelief/bin/reporelief.js . > maintenance-plan.md
- uses: actions/upload-artifact@v4
  with:
    name: maintenance-plan
    path: maintenance-plan.md
```

For reproducible integrations, pin the tool checkout to a reviewed commit SHA. Keep the tool checkout outside your scan root where practical; otherwise its files are included in the audit. Findings are advisory and do not fail CI.

</details>

<details>
<summary><strong>Use it in GitLab CI or Bitbucket Pipelines</strong></summary>

Copy the [GitLab CI example](examples/.gitlab-ci.yml) or the [Bitbucket Pipelines example](examples/bitbucket-pipelines.yml) to the corresponding configuration file at your repository root. Both use Node.js 22, fetch a pinned public RepoRelief revision into a temporary directory outside the scanned checkout, and run the audit without installing dependencies. The image pull and initial tool checkout need network access; the audit itself runs offline without an API token. Download `maintenance-plan.md` from your CI artifacts. Review the report before sharing it, since it contains repository evidence. Findings are advisory; update the pinned SHA only after reviewing the new revision.

</details>

<details>
<summary><strong>Post one sticky PR upkeep comment</strong></summary>

This workflow compares the pull request's head with its merge base and summarizes new broken relative Markdown links and source files without matching test names. Its scan job has read-only repository access. The comment job alone can write PR comments. A clean scan updates an existing summary to show the findings are resolved and skips creating a comment.

Save the workflow as `.github/workflows/pr-upkeep.yml`. Pin both RepoRelief action references to the same reviewed commit SHA before using it.

```yaml
name: PR upkeep
on:
  pull_request_target:
permissions: {}
concurrency:
  group: reporelief-upkeep-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  scan:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      # Checkout the trusted base. Fetch the PR's Git objects without checking out its files.
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.pull_request.base.sha }}
          fetch-depth: 0
      - name: Fetch pull request objects
        env:
          PR_NUMBER: ${{ github.event.pull_request.number }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
        run: |
          git fetch --no-tags origin "refs/pull/$PR_NUMBER/head"
          git cat-file -e "$HEAD_SHA^{commit}"
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - id: scan
        uses: brunnojob/reporelief/.github/actions/pr-upkeep-scan@main
        with:
          base-ref: ${{ github.event.pull_request.base.sha }}
          head-ref: ${{ github.event.pull_request.head.sha }}
          output-file: reporelief-pr-comment.json
      - uses: actions/upload-artifact@v4
        with:
          name: reporelief-pr-comment
          path: reporelief-pr-comment.json
          if-no-files-found: error

  comment:
    needs: scan
    runs-on: ubuntu-latest
    permissions:
      actions: read
      pull-requests: write
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: reporelief-pr-comment
      - uses: brunnojob/reporelief/.github/actions/pr-upkeep-comment@main
        with:
          github-token: ${{ github.token }}
          pr-number: ${{ github.event.pull_request.number }}
```

The base-repository event lets the comment job work on fork PRs. Keep the scan limited to reading PR Git objects as data, and run only reviewed actions and base-branch code in this workflow.

Run the comparison locally with `node bin/pr-upkeep.js scan --base-ref main --head-ref HEAD --output pr-comment.json`.

</details>

## Browser workbench

[Launch the live workbench](https://brunnojob.github.io/reporelief/). Choose **English or PT-BR**; the interface, findings, recommendations, messages and Markdown export follow the selected language. The preference is saved in your browser.

Start with **Run sample audit** before selecting a folder. Choose a **Node API**, **Python API** or **Docs-heavy repo** preset, inspect its fictional files with line numbers, apply five in-memory example changes, and watch the same audit engine recalculate the findings. Restore documentation, add a matching test file, repair links, add CI and a license, or track a maintenance marker. Restart the example at any time. Sample files are displayed as original English source and are never executed. A disappearing signal demonstrates a rule, not proof of correctness, working CI or measured test coverage.

Then select a local folder, filter by priority, or rerun its audit. Export or copy the complete Markdown plan (not just the filtered findings), or download the complete machine-readable JSON report. Copying requires browser clipboard access; Markdown download is available if that access is denied. Selected files are processed in the browser without uploading them. Directory selection works in browsers supporting `webkitdirectory`.

GitHub READMEs do not run JavaScript or arbitrary iframe embeds, so the README embeds the animated preview and live workflow badges; the interactive tool lives on Pages.

## Honest boundaries

This release uses static text and filename heuristics. It does **not** measure test coverage, prove correctness, generate tests, build a semantic call graph or rewrite source code. README keywords and test-name matches can produce false positives or miss unconventional structures.

The CLI skips symlinks, environment files, common generated directories, binary files and files over 512 KB. Scans are capped at 20 MB of text and 10,000 files. Only scanned files contribute to findings. Exclusions are not a secret scanner; inspect exports before sharing them.

## Development and testing

```bash
npm test
npm run check
npm run audit
```

Node's built-in test runner covers missing repository essentials, matching tests, path normalization and legacy-module signals. CI runs Node.js 22 and 24 on Linux and Windows and checks that the browser and CLI engines stay identical.

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Suggested starter tasks include Python test-name conventions, more language fixtures and accessibility improvements. Feature requests should include a concrete input and expected finding.

## Support the project

If RepoRelief saves you maintenance time, [buy brunnodev a coffee](https://buymeacoffee.com/brunnodev).

## Useful Links

- [All Open-Source](https://brunnodev.store/#community)
- [brunnodeveloper](https://github.com/brunnnodeveloper)
- [Brazillian Services](https://brunnojob.tech/)
- [Youtube](https://www.youtube.com/@brunnojob)


MIT · Built by [brunnodev.store](https://brunnodev.store)
