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

Requires Node.js 22 or later and Git. No npm installation, API key or account required.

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

# Compare committed changes with a base revision (run inside the tool checkout)
node bin/reporelief.js /path/to/project --changed main
```

`--changed` uses `git diff BASE...HEAD`. It requires the base revision in the target repository and excludes uncommitted changes. A comparison against the current branch produces no changed files.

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

The scan job runs read-only and compares the base and head commits for newly broken relative Markdown links and source files without a matching test name. The separate comment job receives `pull-requests: write` to create or update one marked comment. When zero new findings are introduced, nothing is posted; later pushes with findings update the same comment in place.

Copy this workflow to `.github/workflows/pr-upkeep.yml` and pin both action references to a reviewed commit SHA instead of `@main`:

```yaml
name: PR upkeep
on:
  pull_request:
permissions:
  contents: read
jobs:
  scan:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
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
          comment-file: reporelief-pr-comment.json
          pr-number: ${{ github.event.pull_request.number }}
```

Forked pull requests receive a read-only token, so the comment job cannot write there; avoid switching to `pull_request_target` unless the security trade-off is understood. Run the comparison locally with `node bin/pr-upkeep.js scan --base-ref main --head-ref HEAD --output pr-comment.json`.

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

MIT · Built by [brunnodev.store](https://brunnodev.store)
