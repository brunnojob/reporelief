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
| “Where should I add tests?” | Flags modules without matching test filenames |
| “I'm afraid to touch this file” | Highlights large modules and suggests characterization tests |
| “What do I review?” | Builds a change checklist and lists matching tests from a Git diff |
| “Checks only run on my machine” | Detects missing GitHub Actions workflows |
| “Can we reuse this?” | Detects a missing root license |

## Inspect a real finding before running anything

Browse the [tiny fixture repository](examples/neglected-repo/) and its [generated Markdown report](examples/maintenance-plan.md).

The fixture intentionally contains a broken link on line 4 of `docs/guide.md`:

```text
docs/guide.md:4: ./setup.md -> docs/setup.md
```

Fix it by restoring `docs/setup.md` or updating the link from the guide's directory.

```bash
node bin/reporelief.js examples/neglected-repo
```

Relative inline links, images and defined reference links are checked against the local path inventory. Query strings and fragments are stripped for path lookup; URL-encoded filenames are decoded. Directories count as existing targets. External URLs, root-relative paths, anchors, HTML links and fenced/inline code examples are not validated. This is a bounded Markdown heuristic, not a full CommonMark parser. Excluded files and directories can appear missing; no instruction correctness is inferred.

## Quick start

Requires Node.js 22 or later. Only changed-file reviews need Git.

After publication on npm, run `npx --yes reporelief` in a project directory.
The first download requires network access. The audit itself runs offline.
To try this checkout before publication, run `npm pack` here and then
`npx --offline --yes --package=/absolute/path/reporelief-1.0.0.tgz reporelief`
from the directory to scan.

Use `--format table` for a priority summary, `--format json` (or `--json`) for
automation, or `--format markdown` for the default plan. Test matches use
filename and directory heuristics. RepoRelief never measures coverage.

With `--fail-on high|medium|low`, exit status 2 means at least one finding
met or exceeded the threshold. A successful scan otherwise exits 0.
Invalid arguments and scan errors exit 1.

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

# Save an actionable Markdown plan
node bin/reporelief.js /path/to/project > maintenance-plan.md

# Prepare a GitHub issue body for review
node bin/reporelief.js /path/to/project --init-checklist > checklist.md

# Compare committed changes with a base revision (run inside the tool checkout)
node bin/reporelief.js /path/to/project --changed main
```

`--init-checklist` groups audit tasks by priority and sorts them within each group.
Each checkbox pairs evidence with a suggested next step. A clean audit prints nothing.
Review paths before sharing the output, for example with `gh issue create --body-file checklist.md`.
Use `--json` or `--changed` separately for the full report or a change review.

`--changed` uses `git diff BASE...HEAD`. It requires the base revision in the target repository and excludes uncommitted changes. A comparison against the current branch produces no changed files.

## Project configuration

Put `.reporeliefrc.json` in the directory you scan. The CLI and browser use the existing defaults when it is absent. To use a different file in the CLI, pass `--config PATH` (relative to your working directory); this replaces the root config rather than merging with it. An explicitly requested missing file or an invalid config reports an error.

Run `node bin/reporelief.js /path/to/project --init` to write a starter `.reporeliefrc.json` that references the schema. It refuses to replace an existing file unless you add `--force`; `--config PATH` chooses a different file.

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
- **Test mappings:** Keep the default filename heuristics and add explicit pairs for source and test files. Both templates use `{path}` once and may use `{package}` once. In the example, `packages/shop/src/auth/user.ts` maps to `packages/shop/checks/auth/user.case.ts`, not another package’s test. A name match is not measured coverage.
- **Severity:** Set a rule family to `high`, `medium`, `low` or `off`. For example, `docs.link` covers all missing Markdown targets. The [bundled schema](reporelief.schema.json) lists the supported rule names and offers editor completion. RepoRelief never fetches it during a scan.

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

Every finding provides a rule identifier, priority, evidence and a suggested action. There is no invented quality score.

</details>

<details>
<summary><strong>Preview fixes for broken relative Markdown links</strong></summary>

    node bin/reporelief.js /path/to/your/project --fix-links
    node bin/reporelief.js /path/to/your/project --fix-links --write

The first command prints a unified diff. Review it before applying changes with the second command. The fixer looks for a uniquely closest path with the same name and reports ties or missing candidates on stderr. It preserves queries and fragments and follows repository ignore rules. Use it separately from report and checklist options.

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

Start with **Run sample audit** before selecting a folder. Inspect fictional files with line numbers, apply five in-memory example changes, and watch the same audit engine recalculate the findings. Restore documentation, add a matching test file, add CI and a license, or track a maintenance marker. Restart the example at any time. Sample files are displayed as original English source and are never executed. A disappearing signal demonstrates a rule, not proof of correctness, working CI or measured test coverage.

Then select a local folder, filter by priority, rerun its audit or export the plan. Selected files are processed in the browser without uploading them. Directory selection works in browsers supporting `webkitdirectory`.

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
