# AI Development Log

A concise, factual record of AI-assisted collaboration during this assignment. It documents architectural decisions, agent proposals, mistakes, corrections, verification results, and human contributions to support technical interview walkthroughs.

Entries are added only for significant tasks or milestones (not trivial fixes or formatting) and require user review before being treated as final.

## Entry Template

```markdown
### <Number> — <Short Title>

- **Date:** YYYY-MM-DD
- **Model:** <Known model name, or Unknown>
- **Task & Objective:** <What was requested and the goal>
- **Proposed Approach:** <Approach proposed by the agent and alternatives considered>
- **Decisions & Ownership:**
  - **Agent-proposed:** <Decisions suggested by the agent>
  - **User-approved / User-made:** <Decisions explicitly approved or made by the user>
- **Issues & Incorrect Suggestions:**
  - <Mistakes, wrong assumptions, unnecessary abstractions, or over-engineering found, and how they were resolved>
- **Corrections & Human Interventions:**
  - <Manual changes, pushback, or direction explicitly described by the user>
- **Verification:**
  - <Tests, type checks, and code reviews actually run and their observed results>
```

---

## Entries

### 1 — Architecture Design & Test Scenario Specification

- **Date:** 2026-12-12
- **Model:** Gemini 4 Neon High
- **Task & Objective:** Analyze the elevator control system assignment, agree on the domain model and extensibility design before writing implementation code, and document the plan and behavioral test scenarios in `docs/design-decisions.md` and `docs/test-scenarios.md`.
- **Proposed Approach:** Object-oriented TypeScript domain model (`ElevatorController`, `Elevator`, immutable `ElevatorSnapshot`) with constructor dependency injection and the Strategy Pattern for `ElevatorSchedulingStrategy` (`DirectionalProximityStrategy`, `NearestElevatorStrategy`) and `RouteStrategy` (`LookRouteStrategy`, `FifoRouteStrategy`), driven deterministically via `step()`. Alternatives evaluated included plain floor numbers vs. typed requests, deferred vs. eager dispatch, explicit door-open dwell steps vs. single-step move-and-serve, strict SCAN vs. LOOK, and live `Elevator` getters vs. `ElevatorSnapshot`. Full details are documented in `docs/design-decisions.md` and `docs/test-scenarios.md`.
- **Decisions & Ownership:**
  - **Agent-proposed:** Typed `HallCall` and `DestinationRequest` union; eager hall-call dispatch; single-step move-and-serve; directional LOOK (instead of strict SCAN) alongside FIFO; `RouteStrategy` returning `ElevatorRequest | null`; `DirectionalProximityStrategy` + `NearestElevatorStrategy` pair; immutable `ElevatorSnapshot`; controller facade exposing both `requestElevator` and `selectDestination`; step-driven current-floor serving with building-wide hall-call deduplication; lightweight `OUT_OF_SERVICE` status in v1; nested `src/strategies/{routing,scheduling}/` layout with PascalCase filenames.
  - **User-approved / User-made:** Defined the initial stack and architectural direction (TypeScript, Node.js, pnpm, Vitest, OOP domain model, constructor DI, Strategy Pattern, deterministic `step()`); explicitly approved typed requests, single-step move-and-serve, LOOK + FIFO, `DirectionalProximityStrategy` + `NearestElevatorStrategy`, controller facade API, uniform step-driven current-floor handling + building-wide deduplication, and `ElevatorSnapshot`; excluded `OUT_OF_SERVICE` from v1; required all-busy elevators to remain eligible for best-effort dispatch; directed flat `src/routing/` and `src/scheduling/` directories and lowercase `kebab-case` filenames; requested Given / When / Then test scenarios split across the three planned suites in `docs/test-scenarios.md`.
- **Issues & Incorrect Suggestions:**
  - Agent initially grouped unavailable elevators without separating "all elevators busy" from "all elevators out of service"; clarified after user pushback that busy elevators always remain eligible.
  - Agent proposed implementing a lightweight `OUT_OF_SERVICE` status in v1; dropped as unnecessary scope after user pushback.
  - Agent caught a pre-implementation routing edge case where returning a bare floor number from `RouteStrategy` could stall `FifoRouteStrategy` on opposite-direction hall calls; resolved by returning `ElevatorRequest | null`.
  - Agent's first draft of `docs/design-decisions.md` included overly verbose rationale subsections ("Why ...?") and extra directory nesting (`src/strategies/...`); simplified and flattened per user feedback.
- **Corrections & Human Interventions:**
  - User clarified that when all elevators are busy, the controller should still assign the request to the best elevator.
  - User deferred `OUT_OF_SERVICE` out of v1 to keep the initial design focused.
  - User questioned the purpose of `ElevatorSnapshot` before approving it.
  - User trimmed verbose rationale blocks in `docs/design-decisions.md`, flattened `src/routing/` and `src/scheduling/`, and standardized on lowercase `kebab-case` filenames.
- **Verification:** Interactive design review completed with user; `docs/design-decisions.md` and `docs/test-scenarios.md` created and reviewed. No implementation code or automated tests run yet (`Not run`).

### 2 — Design & Test Scenario Cross-Review and Refinement

- **Date:** 2026-12-13
- **Model:** Claude Opus 5.5 (Medium) (initial review) and Gemini 4 Neon (High) (point-by-point audit & updates)
- **Task & Objective:** Review `docs/design-decisions.md` and `docs/test-scenarios.md` prior to implementation to catch logic bugs, underspecified rules, and missing test coverage, then validate and apply each finding against the agreed architecture.
- **Proposed Approach:** Two-stage review: first a full static critique of both documents, followed by a point-by-point evaluation (validity, detailed failure trace, root cause, and minimal fix) before editing. Alternatives evaluated included fixing vs. removing Scenario 1.5, insertion-order vs. `'UP'` tie-breaking in `LookRouteStrategy`, elevator-ID vs. registration-order tie-breaking in scheduling strategies, explicit `FloorRange` on both `ElevatorController` and `Elevator` vs. deriving controller `FloorRange` from `elevators[0]`, and keeping vs. removing `Elevator.hasHallCall`. Full updated rules and scenarios are recorded in `docs/design-decisions.md` and `docs/test-scenarios.md`.
- **Decisions & Ownership:**
  - **Agent-proposed:**
    - _Initial review (Claude Opus 5.5):_ Flagged Scenario 1.5 geometry error, hall-call clearing bug under FIFO/LOOK turnaround, Scenario 2.5 missing Tier 3 fallback, implicit movement direction update, undefined same-floor heading, missing `LookRouteStrategy` `IDLE` tie-break, inclusive Tier 1 boundary (`<=` / `>=`), registration-order scheduling tie-breaking, unchecked `FloorRange` mismatch and undocumented constructors, state-diagram wording gap, v1 trade-off notes (no hall-call reassignment, straight-line fallback distance), removal of `hasHallCall`, constructive `Given` setups, bounded `stepUntilIdle` / exact step counts, explicit test defaults, and missing edge-case scenarios.
    - _Audit & refinement (Gemini 4 Neon):_ Identified a flaw in the initial review's hall-call clearing suggestion and proposed the heading-based 3-step arrival rule; unified request-heading derivation for same-floor `HallCall`s; proposed insertion-order tie-breaking for `LookRouteStrategy` from `IDLE`; documented constructor signatures and `readonly id` / `readonly floorRange` on `Elevator`; caught an unreachable `Given` state in Scenario 3.2 (`E1` at `minFloor = 0` already moving `UP`); updated the state diagram and added exact step counts plus 8 new scenarios (including plain-`ElevatorSnapshot` strategy unit tests).
  - **User-approved / User-made:**
    - Directed a point-by-point review workflow (validity, root cause, minimal solution) before editing and kept all changes uncommitted.
    - Decided to remove Scenario 1.5 entirely instead of fixing it, since SCAN is not implemented and LOOK's early reversal is already covered by Scenarios 1.4 and 1.5.
    - Raised the real-world zoned/express elevator case (`0..20` and `20..25` shafts in one building), deciding that both `ElevatorController` (building range) and `Elevator` (`readonly floorRange`) should own `FloorRange`, validated equal in v1 with zoned-shaft extensibility documented in Section 7.
    - Approved the heading-based arrival serving rule, explicit movement direction update, same-floor heading rule, insertion-order routing tie-break, inclusive Tier 1 boundary, registration-order scheduling tie-break, updated state diagram, v1 trade-off notes, removal of `hasHallCall`, and all remaining test-scenario fixes and additions.
- **Issues & Incorrect Suggestions:**
  - The initial `docs/design-decisions.md` arrival rule cleared hall calls matching _"served or travel direction"_, which could drop opposite-direction hall calls when approaching from the opposite side (e.g., FIFO moving `DOWN` to serve `HallCall(3, UP)` cleared `HallCall(3, DOWN)`) and wasted a 0-movement tick on LOOK turnarounds (`Destination(7)` + `HallCall(7, DOWN)`).
  - The first reviewer's suggested fix (_"if going idle, clear all hall calls at the floor"_) was itself flawed — unreachable while a hall call remains at `currentFloor`, and unsafe if forced because it would drop an opposite-direction hall call before boarding passengers call `selectDestination`. Resolved by only piggybacking a matching `HallCall` when stopping for a `DestinationRequest`, based on the next request's heading.
  - Original test scenarios contained an impossible setup in Scenario 1.5 (`Destination(2)` placed above `currentFloor = 1`), a Tier 1 match instead of Tier 3 fallback in Scenario 2.5, and an unreachable initial state in Scenario 3.2 (`E1` at `minFloor = 0` already moving `UP`).
  - Gemini initially proposed fixing Scenario 1.5 before the user pointed out it existed only to contrast with unimplemented SCAN and should be dropped.
- **Corrections & Human Interventions:**
  - User requested an independent design/test review and switched models to audit each review point individually.
  - User manually fixed broken step numbering in `docs/design-decisions.md` during the review.
  - User removed Scenario 1.5 rather than keeping a SCAN-comparison test.
  - User introduced the zoned/express elevator domain requirement to settle `FloorRange` ownership and Section 7 extensibility.
  - User directed recording v1 simplicity trade-offs explicitly and dropping `hasHallCall` to keep `Elevator`'s public interface minimal.
- **Verification:**
  - Cross-model static review and manual step-by-step trace of all scenarios in `docs/test-scenarios.md` against `docs/design-decisions.md`. No implementation code or automated tests run yet (`Not run`).

### 3 — Project Tooling, Prettier Setup & Agent Verification Rules

- **Date:** 2026-12-13
- **Model:** Gemini 4 Neon (High)
- **Task & Objective:** Finalize the TypeScript, pnpm, and Vitest project setup, add Prettier formatting, and update agent instructions (`AGENTS.md`, `.agents/skills/document-work/SKILL.md`) so type checking and format checking are enforced before finishing work.
- **Proposed Approach:** Align tooling with the assignment's submission constraints (public repo, no global installs beyond a standard toolchain, single-command test execution) while keeping strict static checks in place. Key trade-offs evaluated:
  - **Typecheck-only (`noEmit: true`) vs. compiled `dist/` build:** Because reviewers run the suite directly and may modify elevator configurations in code, emitting a compiled artifact adds friction with no runtime benefit. Pairing `noEmit: true` with `"module": "esnext"` and `"moduleResolution": "bundler"` also enables clean extensionless imports in TypeScript rather than requiring `.js` specifiers under `nodenext`.
  - **Local `prettier` `devDependency` vs. VS Code extension only:** Relying solely on editor format-on-save keeps dependencies smaller, but cannot enforce formatting on CLI or agent-edited files. Adding `prettier` locally pins one version for both the editor extension and CLI `format:check` without requiring any global install.
  - **Implicit vs. hardcoded commands in `AGENTS.md`:** Referencing the verification scripts defined in `package.json` avoids instructions going stale if script names change later.
- **Decisions & Ownership:**
  - **Agent-proposed:** Typecheck-only TypeScript config (`noEmit: true`, `esnext` + `bundler` resolution, strict compiler checks, Node types enabled); adding a `typecheck` script; comparing local Prettier vs. extension-only formatting; updating agent instructions to mandate pre-completion test, type, and format verification.
  - **User-approved / User-made:** Initialized the TypeScript, pnpm, Vitest, and `tsx` setup; ruled out a build step based on the submission requirements; adopted the `noEmit` + `bundler` TypeScript setup; chose to install `prettier` locally with `singleQuote: true` and format existing docs; directed updating agent docs to enforce verification and reference `package.json` scripts implicitly.
- **Issues & Incorrect Suggestions:**
  - Initial `tsc --init` output contained `"types": []` (blocking `@types/node`), unused React JSX settings, and emit flags without an `outDir`, which would have broken Node globals and scattered compiled output beside source files; caught during config review and cleaned up.
  - Agent's initial `AGENTS.md` edit hardcoded specific `pnpm` script names; revised to reference `package.json` scripts implicitly per user feedback.
- **Corrections & Human Interventions:**
  - User brought in the submission email requirements to settle the no-build (`noEmit: true`) direction.
  - User manually edited and split-committed the base project setup (`f71f35b`), configured Prettier, and formatted `docs/design-decisions.md` and `docs/test-scenarios.md`.
  - User questioned whether Prettier was needed as a dependency when using format-on-save, then opted for a local `devDependency` after weighing consistency across editor and agent edits.
  - User requested an implicit reference to `package.json` scripts in `AGENTS.md`.
- **Verification:**
  - `pnpm exec tsc --showConfig`: passed.
  - Dependency `engines` check confirmed Node 22 LTS, 24 LTS, and Node `v26.15.0` compatibility.
  - `pnpm typecheck` and `pnpm format:check`: both passed across the repository.
  - `pnpm test`: `Not run` (no test suites implemented yet).

### 4 — Phased Core Implementation & Behavioral Test Suites

- **Date:** 2026-12-13
- **Model:** Gemini 4 Neon (High)
- **Task & Objective:** Plan and implement the v1 elevator control system building on the previously committed core domain types and error classes (`src/domain/types.ts`, `src/domain/errors.ts`): routing strategies, scheduling strategies, `Elevator`, `ElevatorController`, public barrel exports (`src/index.ts`), and all three behavioral Vitest suites from `docs/test-scenarios.md`.
- **Proposed Approach:** Dependency-ordered phased implementation (`src/routing/` → `src/scheduling/` → `src/domain/` & `src/index.ts` → `tests/` → polish/docs) following `docs/design-decisions.md` and strict `tsconfig.json` compiler rules (`verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). Alternatives evaluated included extracting a shared `src/domain/validation.ts` module vs. keeping compact validation local to preserve the agreed layout, and implementing in one pass vs. checkpointed review phases.
- **Decisions & Ownership:**
  - **Agent-proposed:** Keeping compact floor/boundary validation inside `Elevator` and `ElevatorController` without adding an extra `validation.ts` file; implementing building-wide hall-call deduplication via `getSnapshot().pendingRequests` (preserving `Elevator`'s minimal interface); adding defensive guards (rejecting blank elevator IDs, non-integer `FloorRange`/`initialFloor`, empty elevator lists in scheduling strategies, and unknown IDs returned by custom strategies, plus defensive copies of `FloorRange`/requests); replacing `src/index.ts` with pure barrel exports and testing through the public entry point (`../src`).
  - **User-approved / User-made:** Approved the phased implementation plan; directed pausing at each phase for early inspection, course correction, and storytelling git commits (`d773dda`, `5418a62`, `2d57335`, `13726db`); reviewed and committed each phase manually.
- **Issues & Incorrect Suggestions:**
  - Phase 3 initially failed `pnpm format:check` on `src/domain/elevator.ts`; caught at the phase gate and fixed via `pnpm format` before user review.
- **Corrections & Human Interventions:**
  - User opted for checkpointed phases over a single-pass implementation to inspect each layer and build a clear commit history for the recruitment assignment.
  - User managed all git commits manually.
- **Verification:**
  - Phase 1 (`src/routing/`): `pnpm typecheck` passed; `pnpm format:check` passed.
  - Phase 2 (`src/scheduling/`): `pnpm typecheck` passed; `pnpm format:check` passed.
  - Phase 3 (`src/domain/elevator.ts`, `src/domain/elevator-controller.ts`, `src/index.ts`): `pnpm typecheck` passed; `pnpm format:check` passed (after running `pnpm format` on `src/domain/elevator.ts`).
  - Phase 4 (`tests/`): `pnpm typecheck` passed; `pnpm test` passed (3 test files, 34 tests covering Scenarios 1.1–1.9, 2.1–2.9, 3.1–3.15, and defensive strategy guards); `pnpm format:check` passed.
