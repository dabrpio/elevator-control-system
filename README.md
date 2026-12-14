# Elevator Control System

An object-oriented elevator control system in TypeScript (strict mode) with deterministic `step()` simulation, zoned-shaft support, and independently swappable scheduling and routing strategies.

## Prerequisites & Running

Only standard **Node.js** and **pnpm** are required (no global packages beyond the toolchain, and no separate build step).

- `pnpm install` — installs dependencies
- `pnpm test` — runs the full Vitest suite
- `pnpm demo` — runs a tick-by-tick CLI simulation trace ([examples/demo.ts](examples/demo.ts))

## Design Overview

- **`ElevatorController`** ([src/domain/elevator-controller.ts](src/domain/elevator-controller.ts)): Building facade owning the building `FloorRange`, registered `Elevator` instances, hall-call deduplication, shaft-eligibility filtering, and an injected `ElevatorSchedulingStrategy`.
- **`Elevator`** ([src/domain/elevator.ts](src/domain/elevator.ts)): Single car owning its `id`, `floorRange`, `currentFloor`, `direction`, pending requests, and an injected `RouteStrategy`. Enforces its own floor-bound invariants so it can be tested standalone.
- **`ElevatorSnapshot`** ([src/domain/types.ts](src/domain/types.ts)): Immutable point-in-time DTO passed to strategies and callers so policies can be unit-tested with plain object literals without exposing mutable state.
- **Local extensibility via Strategy Pattern:** Swapping dispatch (`ElevatorSchedulingStrategy`) or car routing (`RouteStrategy`) is a constructor-injection change — demonstrated on identical building setups in [tests/multi-elevator-scheduling.test.ts](tests/multi-elevator-scheduling.test.ts) (Test `2.6`) and [tests/single-elevator.test.ts](tests/single-elevator.test.ts) (Test `1.6`).

For full class/state diagrams and scenario specs, see [docs/design-decisions.md](docs/design-decisions.md) and [docs/test-scenarios.md](docs/test-scenarios.md).

## Assumptions

- **Uniform pace & discrete ticks:** Every elevator moves at the same constant speed — at most 1 floor per `step()`, with no acceleration, deceleration, threads, or timers.
- **Sequential requests (no simultaneous arrivals):** Calls (`requestElevator`, `selectDestination`) are processed synchronously one at a time, so two requests never arrive at the exact same instant; equal candidates break ties deterministically by registration or insertion order.
- **Instantaneous stops (no door-open dwell):** Arrival and serving matching requests happen in the same `step()`, without separate door-opening, dwelling, or closing ticks.
- **Typed requests & explicit destinations:** Floor calls (`HallCall` with `floor` and `direction`) are modeled separately from in-car selections (`DestinationRequest` with `floor`), and passengers press destinations explicitly via `selectDestination()` (no separate passenger entities).
- **Traditional `UP`/`DOWN` hall buttons (not destination dispatch):** Floor panels only support calling `UP` or `DOWN` from a given floor (`HallCall`), not selecting a destination in advance; passengers choose their destination floor (`DestinationRequest`) once inside a car via `selectDestination()` (no separate passenger entities).
- **Deduplication:** Active hall calls deduplicate building-wide on `(floor, direction)` (returning the already-assigned elevator ID); destination requests deduplicate per elevator on `floor`.
- **Eager dispatch, no cancellation or reassignment:** Hall calls are assigned immediately on `requestElevator()`. All eligible elevators remain candidates even when busy, and queued requests stay on their assigned car until served.
- **Contiguous integer zones:** Floors are integers supporting negative basements (e.g., `-2..5`). Each elevator serves a contiguous sub-range within the building's `FloorRange` (no mid-range skip-floor shafts); calls with no eligible shaft throw `InvalidRequestError`.
- **Unbounded capacity & no idle homing:** Cars have no passenger or weight limits, and idle elevators remain at the last floor they served rather than returning to a lobby.

## Scheduling & Routing Strategies

- **Scheduling — `DirectionalProximityStrategy` (default)** vs. **`NearestElevatorStrategy`**:
  - Ranks eligible cars across three tiers: **(1)** en route & aligned (`UP` with `currentFloor <= floor`, or `DOWN` with `currentFloor >= floor`) or `IDLE` at distance `0`; **(2)** `IDLE` cars; **(3)** busy fallback.
  - Breaks ties by floor distance, then fewest pending requests (spreading bursts across idle cars), then registration order for determinism.
  - Chosen to balance low wait times and direction-aware pickup while staying simple and predictable. `NearestElevatorStrategy` (pure minimum floor distance) is included to demonstrate local strategy swappability.
- **Routing — `LookRouteStrategy` (default)** vs. **`FifoRouteStrategy`**:
  - Sweeps in the current direction serving forward-compatible requests, reversing at the furthest pending request rather than traveling to empty building bounds (SCAN).
  - `FifoRouteStrategy` serves strictly in insertion order to demonstrate local route-policy swappability.

## Highlighted Edge Cases

Two domain edge cases in [tests/edge-cases.test.ts](tests/edge-cases.test.ts) directly shaped the design:

1. **Zoned shafts & transfer-floor directional dispatch (`3.16`–`3.18`):** In a `0..20` building with low-rise `E1` (`0..10`) and high-rise `E2` (`10..20`), calling `(10, UP)` at transfer floor `10` must skip `E1` even when `E1` is idle at floor `10`, because `E1` cannot travel above its `maxFloor`. Modeling per-shaft `floorRange` and filtering eligible shafts in `ElevatorController` keeps strategies simple and prevents dead-end assignments.
2. **Sweep-end turnaround with waiting hall calls (`3.3`):** When a car arrives at `Destination(7)` at the top of an upward sweep while `HallCall(7, DOWN)` is waiting, naive "clear matching travel direction" logic either drops opposite-direction calls on arrival or wastes an extra zero-movement tick. Heading-aware serving boards the turnaround hall call on the same tick while preserving any unaligned call.

## What I Would Do Next

With another day, the existing extension seams support:

- **Additional scheduling strategies (`ElevatorSchedulingStrategy`):**
  - _Turnaround-aware ETA_ — estimate full sweep-turnaround travel cost for busy cars instead of straight-line distance (or pair with a deferred hall-call pool re-evaluated each `step()`).
  - _Least-loaded_ — prioritize cars with the fewest pending stops to balance heavy traffic.
  - _Rush-hour / peak-bias_ — bias dispatch toward lobby-bound or upper-floor demand during morning up-peak and evening down-peak periods.
- **Additional routing strategies (`RouteStrategy`):**
  - _Idle-parking / homing LOOK_ — drift idle cars back to a configured home floor (such as the lobby) once their queue empties.
  - _SCAN_ (full-bound sweep) or _Shortest-Seek-Time-First (SSTF)_ for benchmarking throughput and starvation trade-offs against LOOK.
- **Badge-restricted floors:** Inject an authorization policy into `ElevatorController` evaluated during request validation without modifying scheduling or routing.
- **Higher simulation fidelity:** Model car passenger capacity limits, explicit door-open dwell ticks, and express shafts that skip intermediate floors.

## How I Worked

- **How I started:** I watched a similar elevator-problem walkthrough on YouTube to build domain intuition, then used ChatGPT to analyze the assignment expectations and plan my approach before setting up project instructions and working iteratively with coding agents.
- **Models used:**
  - **ChatGPT** — initial problem and expectation analysis.
  - **Gemini 4 Neon (High)** — architecture design, point-by-point audit, tooling setup, phased implementation, zoned shafts, and documentation.
  - **Claude Opus 5.5 (Medium)** — independent cross-review of the design and test scenarios before writing code.
- **Setup brought:** I created [AGENTS.md](AGENTS.md) and the custom [document-work](.agents/skills/document-work/SKILL.md) skill specifically for this exercise, and used built-in `/plan` and `/grill-me` commands to keep design decisions explicit and verify work before finishing.
- **Where the agent was wrong or over-engineered:**
  - Considered explicit door-open dwell states/ticks before simplifying to single-step move-and-serve so the state machine and tests stay clean and predictable.
  - The initial arrival rule could drop opposite-direction hall calls or waste turnaround ticks, and the first cross-reviewer's suggested fix was itself flawed — caught during a point-by-point audit and resolved with heading-based serving.
- **What I did by hand:** I initialized the base project setup (`package.json`, `pnpm`, Vitest, `tsx`) and Prettier config, directed phased reviews, and managed/split all git commits manually. All code in `src/`, `tests/`, and `examples/` was agent-generated under my review and direction.

A full chronological record of decisions, reviews, and corrections is kept in [docs/ai-development-log.md](docs/ai-development-log.md).
