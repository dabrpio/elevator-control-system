# Design Decisions — Elevator Control System

## Overview

Architecture and design plan for an object-oriented elevator control system built with **TypeScript (strict mode)**, **Node.js**, **pnpm**, and **Vitest**.

Core design principles:

- **Pure domain model:** No UI, persistence, networking, threads, or timers.
- **Deterministic simulation:** Time advances exclusively via explicit `step()` calls.
- **Composition and Dependency Injection:** Strategies and configuration are injected via constructors.
- **Local extensibility:** Scheduling (`ElevatorSchedulingStrategy`) and routing (`RouteStrategy`) policies can be swapped without modifying core entities.

---

## Architecture

```mermaid
classDiagram
    class ElevatorController {
        -elevators: Map~string, Elevator~
        -schedulingStrategy: ElevatorSchedulingStrategy
        -floorRange: FloorRange
        +requestElevator(floor, direction): string
        +selectDestination(elevatorId, floor): void
        +step(): void
        +getElevators(): readonly ElevatorSnapshot[]
        +getElevator(elevatorId): ElevatorSnapshot
    }

    class Elevator {
        +readonly id: string
        +readonly floorRange: FloorRange
        -currentFloor: number
        -direction: Direction
        -requests: ElevatorRequest[]
        -routeStrategy: RouteStrategy
        +addHallCall(call): void
        +addDestination(floor): void
        +step(): void
        +getSnapshot(): ElevatorSnapshot
    }

    class ElevatorSchedulingStrategy {
        <<interface>>
        +selectElevator(call, elevators): string
    }

    class DirectionalProximityStrategy
    class NearestElevatorStrategy

    class RouteStrategy {
        <<interface>>
        +selectNextRequest(elevator): ElevatorRequest | null
    }

    class LookRouteStrategy
    class FifoRouteStrategy

    ElevatorController o-- "1..*" Elevator : coordinates
    ElevatorController --> ElevatorSchedulingStrategy : delegates dispatch
    Elevator --> RouteStrategy : delegates routing
    ElevatorSchedulingStrategy <|.. DirectionalProximityStrategy
    ElevatorSchedulingStrategy <|.. NearestElevatorStrategy
    RouteStrategy <|.. LookRouteStrategy
    RouteStrategy <|.. FifoRouteStrategy
```

---

## 1. Domain Model

### Core Types

```ts
export type CallDirection = "UP" | "DOWN";
export type Direction = CallDirection | "IDLE";

export interface FloorRange {
  readonly minFloor: number;
  readonly maxFloor: number;
}

export interface HallCall {
  readonly type: "HALL";
  readonly floor: number;
  readonly direction: CallDirection;
}

export interface DestinationRequest {
  readonly type: "DESTINATION";
  readonly floor: number;
}

export type ElevatorRequest = HallCall | DestinationRequest;

export interface ElevatorSnapshot {
  readonly id: string;
  readonly currentFloor: number;
  readonly direction: Direction;
  readonly pendingRequests: readonly ElevatorRequest[];
}
```

### Entities

- **`ElevatorController`**: Building-level coordinator and primary API facade.
  - Constructed via `new ElevatorController({ floorRange, elevators, schedulingStrategy? })` (`schedulingStrategy` defaults to `DirectionalProximityStrategy`).
  - Owns the building `FloorRange`, registered `Elevator` instances (by unique `id`), and an injected `ElevatorSchedulingStrategy`. In v1, validates at construction that each elevator's `floorRange` matches the building's `floorRange`.
  - `requestElevator(floor, direction): string` — validates floor/direction bounds, deduplicates active building-wide hall calls, selects an elevator via `ElevatorSchedulingStrategy`, assigns the `HallCall`, and returns the assigned elevator ID.
  - `selectDestination(elevatorId, floor): void` — validates elevator ID and floor bounds, then delegates to `elevator.addDestination(floor)`.
  - `step(): void` — advances all elevators by one tick in registration order.
  - `getElevators()` / `getElevator(id)` — exposes immutable `ElevatorSnapshot` views of current state.

- **`Elevator`**: Single elevator car owning its `readonly id`, `readonly floorRange`, `currentFloor`, `direction`, insertion-ordered `ElevatorRequest[]`, and injected `RouteStrategy`.
  - Constructed via `new Elevator({ id, initialFloor, floorRange, routeStrategy? })` (`routeStrategy` defaults to `LookRouteStrategy`).
  - Enforces its own floor-bound invariants so it can be unit-tested independently of `ElevatorController`.
  - Exposes `id`, `floorRange`, `addHallCall`, `addDestination`, `step`, and `getSnapshot`.

- **`ElevatorSnapshot`**: Plain immutable point-in-time DTO passed to strategies and external callers, preventing state mutation and allowing strategies to be unit-tested with plain object literals.

---

## 2. Hall Calls vs. Destination Requests

| Aspect            | `HallCall`                                         | `DestinationRequest`                              |
| ----------------- | -------------------------------------------------- | ------------------------------------------------- |
| **Origin**        | Floor button outside an elevator                   | Floor button inside a specific elevator           |
| **Payload**       | `{ type: 'HALL', floor, direction }`               | `{ type: 'DESTINATION', floor }`                  |
| **Entry Point**   | `controller.requestElevator(floor, direction)`     | `controller.selectDestination(elevatorId, floor)` |
| **Dispatch**      | Assigned via `ElevatorSchedulingStrategy`          | Bound directly to a specific elevator             |
| **Direction**     | `UP` or `DOWN` (preserved for directional routing) | Direction-agnostic                                |
| **Deduplication** | Building-wide on `(floor, direction)`              | Per-elevator on `floor`                           |

---

## 3. State Machine & Simulation (`step()`)

Each `step()` advances an elevator by **at most one floor**, serving matching requests in the same step upon arrival (no separate door-dwell tick).

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> IDLE : no requests, or serves final request
    IDLE --> MOVING_UP : steps/serves, next heading UP
    IDLE --> MOVING_DOWN : steps/serves, next heading DOWN
    MOVING_UP --> MOVING_UP : moves +1 / serves en route, next heading UP
    MOVING_UP --> MOVING_DOWN : arrives and serves, next heading DOWN
    MOVING_UP --> IDLE : arrives and serves, no requests remain
    MOVING_DOWN --> MOVING_DOWN : moves -1 / serves en route, next heading DOWN
    MOVING_DOWN --> MOVING_UP : arrives and serves, next heading UP
    MOVING_DOWN --> IDLE : arrives and serves, no requests remain
```

### `Elevator.step()` Execution Order

1. Query `nextRequest = routeStrategy.selectNextRequest(this.getSnapshot())`.
2. If `null`, set `direction = 'IDLE'` and return.
3. Move at most 1 floor toward `nextRequest.floor`:
   - If `nextRequest.floor > currentFloor`, set `direction = 'UP'` and increment `currentFloor` by `1`.
   - If `nextRequest.floor < currentFloor`, set `direction = 'DOWN'` and decrement `currentFloor` by `1`.
   - If `nextRequest.floor === currentFloor`, do not move.
4. If `currentFloor === nextRequest.floor`:
   - Define the heading for a request `r` as `'UP'` if `r.floor > currentFloor`, `'DOWN'` if `r.floor < currentFloor`, or `r.direction` if `r.floor === currentFloor` (guaranteed to be a `HallCall` once destinations at `currentFloor` are cleared).
   - Remove `nextRequest` and any `DestinationRequest` at `currentFloor`.
   - If `nextRequest` was a `DestinationRequest`, query `routeStrategy.selectNextRequest(...)` and, if non-null, remove any `HallCall` at `currentFloor` matching its heading.
   - Update `direction`: `'IDLE'` if no requests remain; otherwise the heading of `routeStrategy.selectNextRequest(...)`, so snapshots reflect turnaround headings before the next tick.

---

## 4. Policies (Strategy Pattern)

### `ElevatorSchedulingStrategy`

```ts
export interface ElevatorSchedulingStrategy {
  selectElevator(
    hallCall: HallCall,
    elevators: readonly ElevatorSnapshot[],
  ): string;
}
```

Hall calls are assigned eagerly on `requestElevator()`. All elevators remain eligible even when busy.

- **`DirectionalProximityStrategy` (Default):** Ranks candidates across three priority tiers, breaking ties by floor distance, then fewest pending requests, then registration order:
  1. **En route & aligned** (`direction === 'UP'` with `currentFloor <= hallCall.floor`, or `direction === 'DOWN'` with `currentFloor >= hallCall.floor`) or **`IDLE` at `distance === 0`**.
  1. **`IDLE`** elevators, ordered by distance.
  1. **Busy fallback** (elevators moving away or in the opposite direction; ranked by straight-line floor distance for simplicity in v1 rather than estimating full turnaround travel distance).
- **`NearestElevatorStrategy` (Alternative):** Picks the elevator with minimum `|currentFloor - hallCall.floor|` regardless of direction or load, breaking ties by registration order. Used in tests to demonstrate strategy swappability on identical scenarios.

### `RouteStrategy`

```ts
export interface RouteStrategy {
  selectNextRequest(elevator: ElevatorSnapshot): ElevatorRequest | null;
}
```

- **`LookRouteStrategy` (Default):** Directional elevator LOOK (sweeps to the furthest pending request in the current direction before reversing, rather than traveling to empty `minFloor`/`maxFloor` bounds):
  1. Determines sweep direction from `elevator.direction`. When `IDLE`, selects the request with minimum `|req.floor - currentFloor|` (breaking ties by insertion order — earliest-queued first) and derives the initial sweep direction from it (`'UP'` if above, `'DOWN'` if below, or `req.direction` if it is a `HallCall` at `currentFloor`; defaults to `'UP'` for a `DestinationRequest` at `currentFloor`).
  2. Selects the closest forward-compatible request (`DestinationRequest` or same-direction `HallCall`) ahead of or at `currentFloor`.
  3. If none exist, selects the furthest opposite-direction `HallCall` ahead so the return sweep serves stops in order.
  4. If nothing remains in the current direction, reverses direction and repeats.
- **`FifoRouteStrategy` (Alternative):** Always returns `pendingRequests[0] ?? null` without opportunistic intermediate stops.

---

## 5. Key Architectural Decisions

| Decision                    | Selection                                      | Alternative                   | Rationale                                                                                                                                            |
| --------------------------- | ---------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Request model**           | Typed `HallCall` + `DestinationRequest`        | Plain floor numbers           | Preserves call direction for LOOK routing and keeps same-floor `UP`/`DOWN` calls distinct.                                                           |
| **Dispatch timing**         | Eager assignment in `requestElevator()`        | Deferred pool in `step()`     | Minimal controller state; assignment is immediately observable in tests (for simplicity in v1, assigned calls are not dynamically reassigned later). |
| **Stop semantics**          | Move-and-serve in one `step()`                 | Explicit door-open dwell step | Simpler state machine and direct 1-step-per-floor test progression.                                                                                  |
| **Directional routing**     | LOOK                                           | Strict SCAN                   | Avoids unnecessary travel to unrequested `minFloor`/`maxFloor` boundaries.                                                                           |
| **`RouteStrategy` output**  | `ElevatorRequest \| null`                      | `number \| null`              | Keeps serving aligned with the selected request across both FIFO and LOOK strategies.                                                                |
| **State exposure**          | Immutable `ElevatorSnapshot`                   | Live `Elevator` references    | Enforces read-only access for strategies/callers and simplifies strategy unit tests.                                                                 |
| **Destination API**         | Exposed on `ElevatorController` and `Elevator` | `Elevator` only               | Single facade for system tests while preserving standalone `Elevator` testing.                                                                       |
| **Out-of-service handling** | Deferred from v1                               | Implemented upfront           | Keeps v1 concise while preserving clean extension seams.                                                                                             |

---

## 6. Invariants & Edge Cases

- **Floor ranges:** Supports any integer range with `minFloor < maxFloor`, including negative basement floors (e.g., `-2..10`).
- **Validation:** Out-of-range or non-integer floors, invalid boundary calls (`UP` at `maxFloor`, `DOWN` at `minFloor`), unknown `elevatorId`, empty elevator lists, duplicate IDs, mismatched elevator/building `FloorRange` (v1), and invalid ranges throw explicit domain errors (`InvalidFloorError`, `InvalidRequestError`, `ElevatorNotFoundError`, `InvalidConfigurationError`).
- **Same-floor `UP` + `DOWN` calls:** Handled as two distinct `HallCall`s, independently scheduled and served by matching heading under LOOK.
- **Deduplication:** Active hall calls deduplicate building-wide (returning the already-assigned elevator ID); destinations deduplicate per elevator.
- **Current-floor requests:** Enqueued and served on the next `step()` without moving, keeping all fulfillment uniformly step-driven.
- **Determinism:** Scheduling tie-breakers fall back to registration order; routing tie-breakers fall back to request insertion order.

---

## 7. Extensibility

Scenarios intentionally deferred from v1 and how the architecture accommodates them locally:

- **Zoned / express elevators:** Because `ElevatorController` owns the building `FloorRange` and each `Elevator` exposes its own `readonly floorRange`, supporting per-shaft zones (e.g., `0..20` and `20..25` in a `0..25` building) only requires relaxing the controller's construction check to allow sub-ranges within the building range and filtering eligible cars in `requestElevator()` to those able to serve `(floor, direction)` before delegating to `ElevatorSchedulingStrategy`.
- **Out-of-service elevator:** Add an orthogonal `OperationalStatus` (`'IN_SERVICE' | 'OUT_OF_SERVICE'`) field to `Elevator`, filter unavailable cars in `ElevatorController`, and re-dispatch unserved `HallCall`s without affecting in-car `DestinationRequest`s.
- **Rush hour / lobby return:** Add a dedicated `ElevatorSchedulingStrategy` or idle-parking `RouteStrategy` biasing idle elevators toward the lobby floor.
- **Badge-restricted floors:** Inject an authorization policy into `ElevatorController` evaluated during request validation without modifying routing or scheduling.

---

## 8. Planned Layout & Verification

```text
src/
  domain/
    types.ts
    errors.ts
    elevator.ts
    elevator-controller.ts
  routing/
    route-strategy.ts
    look-route-strategy.ts
    fifo-route-strategy.ts
  scheduling/
    elevator-scheduling-strategy.ts
    directional-proximity-strategy.ts
    nearest-elevator-strategy.ts
  index.ts
tests/
  single-elevator.test.ts
  multi-elevator-scheduling.test.ts
  edge-cases.test.ts
```

**Verification commands (once implemented):**

- `pnpm typecheck` (`tsc --noEmit`)
- `pnpm test` (`vitest run`)
