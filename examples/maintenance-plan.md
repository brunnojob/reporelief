# RepoRelief maintenance plan

2 files · 0 source files · 0 test files · 9 findings

## [medium] Repair a missing local Markdown target

- docs/guide.md:4: ./setup.md -> docs/setup.md

Restore the target or update the link relative to the source file directory. Only local path existence is checked.

## [high] Make checks repeatable

- No GitHub Actions workflow found

Add CI that runs the actual project checks on pushes and pull requests.

## [medium] Clarify reuse permissions

- No root license file found

Choose and add a license appropriate to the project.

## [low] Review missing community documentation

- CONTRIBUTING.md (root, docs/ or .github/)

Document contribution steps and the project checks.

## [low] Review missing community documentation

- CHANGELOG.md (root, docs/ or .github/)

Document notable changes between releases.

## [low] Review missing community documentation

- SECURITY.md (root or .github/)

Document how to report security vulnerabilities privately.

## [low] Review missing community documentation

- CODE_OF_CONDUCT.md (root or .github/)

Document community behavior expectations and reporting channels.

## [low] Add a pull request template

- PULL_REQUEST_TEMPLATE.md (root, docs/ or .github/)

Add a short checklist of the context and checks a reviewer needs.

## [low] Add issue templates

- .github/ISSUE_TEMPLATE/ folder

Add bug report and feature request templates that ask for the version, the steps and the expected result.

## Change review


Related tests (filename and directory heuristic):

- No related tests identified.

## Limits

- Static heuristics only; no code execution, semantic call graph or measured test coverage.
- Only supplied text files are analyzed. Review recommendations before applying changes.
- Test matching uses filenames and conventional directory layouts. Shared integration tests, custom layouts and multiple source files with the same module key may require manual review.
- Markdown links: bounded inline/reference syntax only; anchors are compared with GitHub-style heading slugs; no external URL, HTML link or instruction validation. Missing targets may be excluded from the supplied inventory.

