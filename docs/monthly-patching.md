# Monthly patching

Update this log in every patching cycle. Prepend a dated section below, newest first. Record exact resolved package versions, reasons for changes, verification, and any remaining findings or blockers. If nothing changes, record that explicitly. See [patching guidance](../AGENTS.md#monthly-patching).

## 2026-12-07

| Dependency                  | From    | To      | Why                                        |
| --------------------------- | ------- | ------- | ------------------------------------------ |
| `@types/node`               | 24.19.2 | 26.6.11 | Align TypeScript definitions with Node 26. |
| `undici-types` (transitive) | 7.24.6  | 8.9.0   | Required by the updated Node typings.      |

Runtime: `.nvmrc` moved from 24 to 26, app/scheduler engines from `>=24.11.0` to `>=26.0.0`, and their shared Docker base from `node:24-alpine` to `node:26-alpine`. Form Runner was unchanged. Made reminder-ID query serialization explicit to preserve behavior with the new typings.

Verification on Node v26.13.1: 86 Jest suites passed (593 tests; 22 skipped and 3 todo; one suite skipped), type-check and CI build passed, lint passed with 19 warnings, and changed code/manifests passed formatting. The Alpine image reported v26.13.1; the full Docker build was blocked by insufficient Docker disk space.

Dedicated before/after dependency audits were not run; this entry does not establish a clean audit result.
