# Test Scenarios — Elevator Control System

Behavior-oriented test specification for the elevator control system, structured in **Given / When / Then** format and mapped directly to the three planned Vitest suites.

### Test Conventions

- **Defaults:** Unless stated otherwise, scenarios use `FloorRange { minFloor: 0, maxFloor: 10 }`, `LookRouteStrategy`, and `DirectionalProximityStrategy`.
- **Step progression & safety limits:** Prefer exact `step()` counts when asserting deterministic trajectories. Any helper that loops until idle (e.g., `stepUntilIdle(controller, maxSteps)`) must enforce a `maxSteps` guard and throw if exceeded.

---

## Suite 1 — Single Elevator & Routing (`tests/single-elevator.test.ts`)

Verifies deterministic single-elevator movement, request lifecycle, and swappable `RouteStrategy` behavior (`LookRouteStrategy` vs. `FifoRouteStrategy`).

### 1.1 Serve a single hall call from idle

- **Given** a building with floors `0..10` and an idle elevator `E1` at floor `0` using `LookRouteStrategy`.
- **When** `requestElevator(3, 'UP')` is called and `step()` runs 3 times.
- **Then** `E1` moves `0 -> 1 -> 2 -> 3` (`direction: 'UP'` while moving), serves `HallCall(3, UP)` on step 3, and ends at floor `3` with `direction: 'IDLE'` and no pending requests.

### 1.2 Complete passenger trip (hall call followed by destination)

- **Given** `E1` has arrived at floor `3` after serving `HallCall(3, UP)`.
- **When** `selectDestination('E1', 7)` is called and `step()` runs 4 times.
- **Then** `E1` moves `3 -> 4 -> 5 -> 6 -> 7`, serves `Destination(7)`, and becomes `'IDLE'`.

### 1.3 Serve an aligned hall call en route (`LookRouteStrategy`)

- **Given** `E1` is at floor `0` with `Destination(8)` and has stepped to floor `2` (`direction: 'UP'`).
- **When** `requestElevator(5, 'UP')` is submitted and `step()` runs 6 more times.
- **Then** `E1` stops and serves `HallCall(5, UP)` on step 3 (floor `5`), maintains `direction: 'UP'`, and serves `Destination(8)` on step 6 (floor `8`).

### 1.4 Skip an opposite-direction hall call until the return sweep (`LookRouteStrategy`)

- **Given** `E1` is idle at floor `0` with `Destination(8)` and `HallCall(5, DOWN)`.
- **When** `step()` runs `11` times.
- **Then** `E1` bypasses floor `5` while traveling `UP`, serves `Destination(8)` on step `8` and reverses to `'DOWN'`, then serves `HallCall(5, DOWN)` on step `11` and becomes `'IDLE'`.

### 1.5 Turnaround for multiple opposite-direction hall calls ahead (`LookRouteStrategy`)

- **Given** `E1` is idle at floor `0` with `HallCall(5, DOWN)` and `HallCall(7, DOWN)`.
- **When** `step()` runs `9` times.
- **Then** `E1` travels `UP` to the furthest call at floor `7`, serves `HallCall(7, DOWN)` on step `7` and updates `direction` to `'DOWN'`, then sweeps down to serve `HallCall(5, DOWN)` on step `9` and becomes `'IDLE'`.

### 1.6 Strategy swap — `LookRouteStrategy` vs. `FifoRouteStrategy`

- **Given** two identical single-elevator setups idle at floor `0` receiving `[Destination(8), HallCall(3, UP), Destination(5)]` — one configured with `LookRouteStrategy` and one with `FifoRouteStrategy`.
- **When** the `LookRouteStrategy` controller steps `8` times and the `FifoRouteStrategy` controller steps `15` times.
- **Then** `LookRouteStrategy` serves floors in directional order (`3` on step `3` -> `5` on step `5` -> `8` on step `8`), whereas `FifoRouteStrategy` serves strictly in arrival order (`8` on step `8` -> `3` on step `13` -> `5` on step `15`) without stopping early at `3` or `5`.

### 1.7 FIFO serves an opposite-direction hall call without stalling or dropping calls (`FifoRouteStrategy`)

- **Given** `E1` idle at floor `5` configured with `FifoRouteStrategy`, receiving `[HallCall(3, UP), Destination(5), HallCall(3, DOWN)]`.
- **When** `step()` runs `6` times.
- **Then** `E1` moves `DOWN` (`5 -> 4 -> 3`), serves `HallCall(3, UP)` on step `2` without stalling and preserves `HallCall(3, DOWN)`, moves `UP` to serve `Destination(5)` on step `4`, then moves `DOWN` to serve `HallCall(3, DOWN)` on step `6` and becomes `'IDLE'`.

### 1.8 Passenger picked up going `UP` selects a destination below (`LookRouteStrategy`)

- **Given** `E1` starts idle at floor `0` with `Destination(8)`, steps twice to floor `2` (`direction: 'UP'`), receives `requestElevator(4, 'UP')`, and steps twice more to arrive at floor `4` (serving `HallCall(4, UP)`, still `direction: 'UP'`).
- **When** `selectDestination('E1', 1)` is called and `step()` runs `11` more times.
- **Then** `E1` finishes its upward sweep first (`4 -> 8`, serving `Destination(8)` on step `4` and reversing to `'DOWN'`), then travels `8 -> 1` to serve `Destination(1)` on step `11` and becomes `'IDLE'`.

### 1.9 Direct `LookRouteStrategy` unit test with plain `ElevatorSnapshot`

- **Given** a plain `ElevatorSnapshot` literal with `currentFloor: 5`, `direction: 'IDLE'`, and equidistant requests `[Destination(3), Destination(7)]` (and a second snapshot with reversed order `[Destination(7), Destination(3)]`).
- **When** `lookRouteStrategy.selectNextRequest(snapshot)` is called directly.
- **Then** it selects `Destination(3)` in the first snapshot and `Destination(7)` in the second, verifying `IDLE` distance ties break by request insertion order without instantiating `Elevator` or `ElevatorController`.

---

## Suite 2 — Multi-Elevator Dispatch & Scheduling (`tests/multi-elevator-scheduling.test.ts`)

Verifies multi-elevator coordination, selection rules, and swappable `ElevatorSchedulingStrategy` behavior (`DirectionalProximityStrategy` vs. `NearestElevatorStrategy`).

### 2.1 Select the nearest idle elevator

- **Given** building `0..10` with idle elevators `E1` at floor `0` and `E2` at floor `8` using `DirectionalProximityStrategy`.
- **When** `requestElevator(6, 'DOWN')` is called and `step()` runs twice.
- **Then** `E2` is assigned and moves `8 -> 7 -> 6`, while `E1` remains `'IDLE'` at floor `0`.

### 2.2 Prefer an elevator already heading toward the call in the same direction

- **Given** `E1` starts at floor `1` with `Destination(9)`, stepped once (now at floor `2`, `direction: 'UP'`), and `E2` is idle at floor `8`, using `DirectionalProximityStrategy`.
- **When** `requestElevator(5, 'UP')` is called.
- **Then** `E1` (en route and aligned) is assigned over idle `E2`, and `E1` serves floor `5` en route to floor `9`.

### 2.3 Prefer an idle elevator over a closer elevator moving in the opposite direction

- **Given** `E1` starts at floor `3` with `Destination(10)`, stepped once (now at floor `4`, `direction: 'UP'`), and `E2` is idle at floor `7`, using `DirectionalProximityStrategy`.
- **When** `requestElevator(5, 'DOWN')` is called.
- **Then** `E2` (idle) is assigned instead of `E1` (closer at distance 1, but moving `UP`).

### 2.4 Prefer an idle elevator already at the call floor

- **Given** `E1` starts at floor `1` with `Destination(8)`, stepped once (now at floor `2`, `direction: 'UP'`), and `E2` is idle at floor `5`, using `DirectionalProximityStrategy`.
- **When** `requestElevator(5, 'UP')` is called and `step()` runs once.
- **Then** `E2` (distance 0) is assigned and serves the call at floor `5` on the next `step()`.

### 2.5 Assign to the best candidate when all elevators are busy

- **Given** building `0..10` with `E1` starting at floor `2` (`Destination(6)`) and `E2` starting at floor `8` (`Destination(4)`), stepped once so `E1` is at floor `3` (`direction: 'UP'`) and `E2` is at floor `7` (`direction: 'DOWN'`), using `DirectionalProximityStrategy`.
- **When** `requestElevator(8, 'DOWN')` is called and `step()` runs 7 times.
- **Then** both elevators fall into the busy-fallback tier (`E1` moving in the opposite direction at distance `5`; `E2` moving `DOWN` away from `8` at distance `1`), so the request is assigned (not rejected) to `E2`; `E1` completes `Destination(6)` (3 steps) and `E2` completes `Destination(4)` then reverses to serve `HallCall(8, DOWN)` (7 steps).

### 2.6 Strategy swap — `DirectionalProximityStrategy` vs. `NearestElevatorStrategy`

- **Given** two identical buildings (`0..10`) where `E1` starts at floor `3` with `Destination(10)`, stepped once (now at floor `4`, `direction: 'UP'`), and `E2` is idle at floor `7` — one controller using `DirectionalProximityStrategy` and one using `NearestElevatorStrategy`.
- **When** `requestElevator(5, 'DOWN')` is called on both controllers.
- **Then** `DirectionalProximityStrategy` assigns `E2` (idle), whereas `NearestElevatorStrategy` assigns `E1` (strictly closest by floor distance: 1 vs. 2).

### 2.7 Deterministic tie-breaking between equal candidates

- **Given** `E1` idle at floor `2` and `E2` idle at floor `8` (registered in order `[E1, E2]`) with equal pending request counts (`0`).
- **When** `requestElevator(5, 'UP')` is called (distance 3 for both).
- **Then** `E1` is deterministically selected by registration order.

### 2.8 Lockstep multi-elevator progression

- **Given** `E1` idle at floor `0` with `Destination(4)` and `E2` idle at floor `10` with `Destination(6)`.
- **When** `controller.step()` is called 4 times.
- **Then** both elevators advance 1 floor per tick (`E1`: `1, 2, 3, 4`; `E2`: `9, 8, 7, 6`) and arrive on step 4.

### 2.9 Direct `DirectionalProximityStrategy` unit test with plain `ElevatorSnapshot`

- **Given** plain `ElevatorSnapshot` literals:
  - _Case A (Tier 1 inclusive boundary):_ `E1` at floor `5` (`direction: 'UP'`, 1 pending request) and `E2` at floor `8` (`direction: 'IDLE'`, 0 pending requests) for `HallCall(5, UP)`.
  - _Case B (Fewest pending requests tie-break):_ `E1` at floor `2` (`direction: 'UP'`, 2 pending requests) and `E2` at floor `2` (`direction: 'UP'`, 1 pending request) for `HallCall(5, UP)`.
- **When** `directionalProximityStrategy.selectElevator(hallCall, snapshots)` is called directly.
- **Then** it selects `'E1'` in Case A (en route & aligned at `currentFloor <= floor` outranks distant `IDLE`) and `'E2'` in Case B (same tier and distance, fewer pending requests), without instantiating `ElevatorController`.

---

## Suite 3 — Invariants & Edge Cases (`tests/edge-cases.test.ts`)

Verifies domain invariants, boundary conditions, deduplication, and defensive guarantees.

### 3.1 Simultaneous `UP` and `DOWN` hall calls on the same floor (multi-elevator)

- **Given** `E1` starts at floor `0` with `Destination(9)` and `E2` starts at floor `10` with `Destination(1)`, stepped once so `E1` is at floor `1` (`direction: 'UP'`) and `E2` is at floor `9` (`direction: 'DOWN'`), using `DirectionalProximityStrategy`.
- **When** `requestElevator(5, 'UP')` and `requestElevator(5, 'DOWN')` are both called.
- **Then** `(5, UP)` is assigned to `E1` and `(5, DOWN)` is assigned to `E2`; each elevator serves only its matching hall call.

### 3.2 Simultaneous `UP` and `DOWN` hall calls on the same floor (single elevator)

- **Given** a single elevator `E1` idle at floor `0` with `Destination(9)`.
- **When** `requestElevator(5, 'UP')` and `requestElevator(5, 'DOWN')` are both called and `step()` runs `13` times.
- **Then** `E1` serves `(5, UP)` on step `5` while retaining `(5, DOWN)`, serves `Destination(9)` on step `9` and reverses to `'DOWN'`, and serves `(5, DOWN)` on step `13` before becoming `'IDLE'`.

### 3.3 Turnaround stop with waiting hall calls at the sweep end

- **Given** two cases at the top of an upward sweep:
  - _Case A (turnaround piggyback):_ `E1` starts idle at floor `3` with `Destination(7)`, steps once to floor `4` (`direction: 'UP'`), then receives `selectDestination('E1', 2)` and `requestElevator(7, 'DOWN')`.
  - _Case B (both `UP` and `DOWN` at sweep end):_ `E1` starts idle at floor `3` with `Destination(7)`, steps once to floor `4` (`direction: 'UP'`), then receives `requestElevator(7, 'UP')` and `requestElevator(7, 'DOWN')`.
- **When** Case A steps `8` times and Case B steps `4` times.
- **Then** in Case A, `E1` arrives at floor `7` on step `3`, serves both `Destination(7)` and `HallCall(7, DOWN)` in the same tick (no wasted 0-movement tick), sets `direction: 'DOWN'`, and serves `Destination(2)` on step `8`; in Case B, `E1` arrives at floor `7` on step `3`, serves `Destination(7)` and `HallCall(7, UP)` while preserving `HallCall(7, DOWN)` with `direction: 'DOWN'`, and serves `HallCall(7, DOWN)` on step `4`.

### 3.4 Building-wide hall-call deduplication

- **Given** idle elevators `E1` at floor `0` and `E2` at floor `10`.
- **When** `requestElevator(3, 'UP')` is called twice before floor `3` is served.
- **Then** both calls return `'E1'`, `E2` receives no requests, and `E1` holds only one `HallCall(3, UP)`.

### 3.5 Re-requesting a hall call after it has been served

- **Given** idle elevators `E1` at floor `0` and `E2` at floor `10`; `requestElevator(3, 'UP')` is called (assigned to `E1`) and `step()` runs `3` times so `E1` serves `HallCall(3, UP)` at floor `3`.
- **When** `requestElevator(3, 'UP')` is called again.
- **Then** the request is accepted as a new `HallCall(3, UP)` (not suppressed as a duplicate), assigned to `E1` (idle at distance `0`), queued in `E1.getSnapshot().pendingRequests`, and served on the next `step()`.

### 3.6 Per-elevator destination deduplication

- **Given** `E1` at floor `0`.
- **When** `selectDestination('E1', 5)` is called twice.
- **Then** `E1.getSnapshot().pendingRequests` contains only one `Destination(5)`.

### 3.7 Current-floor request served on next `step()`

- **Given** `E1` idle at floor `3`.
- **When** `requestElevator(3, 'UP')` (or `selectDestination('E1', 3)`) is called.
- **Then** the request is queued prior to ticking, and a single `step()` serves it without changing `currentFloor` (`3`), leaving `E1` `'IDLE'` with an empty queue.

### 3.8 Stepping an idle elevator with no pending requests is a no-op

- **Given** `E1` idle at floor `3` with no pending requests.
- **When** `controller.step()` is called.
- **Then** `E1` remains at floor `3` with `direction: 'IDLE'` and empty `pendingRequests`.

### 3.9 Negative basement floor range

- **Given** a building with `FloorRange { minFloor: -2, maxFloor: 5 }` and `E1` idle at floor `0`.
- **When** `requestElevator(-2, 'UP')` is called and `step()` runs twice.
- **Then** `E1` moves `0 -> -1 -> -2` and serves `HallCall(-2, UP)`.

### 3.10 Reject invalid boundary hall-call directions

- **Given** a building with floors `0..10`.
- **When** `requestElevator(10, 'UP')` or `requestElevator(0, 'DOWN')` is called.
- **Then** `InvalidRequestError` is thrown and no elevator state changes.

### 3.11 Reject out-of-range and non-integer floors

- **Given** a building with floors `0..10`.
- **When** `requestElevator(-1, 'UP')`, `requestElevator(11, 'DOWN')`, `selectDestination('E1', 12)`, or `selectDestination('E1', 3.5)` is called.
- **Then** `InvalidFloorError` is thrown.

### 3.12 Standalone `Elevator` enforces floor and hall-call invariants without `ElevatorController`

- **Given** a standalone `Elevator` instantiated directly with `floorRange: { minFloor: 0, maxFloor: 10 }` and `initialFloor: 0`.
- **When** `addDestination(-1)`, `addDestination(11)`, `addDestination(2.5)`, or `addHallCall({ type: 'HALL', floor: 11, direction: 'DOWN' })` is called, or `addHallCall` is called with invalid boundary directions `(10, 'UP')` / `(0, 'DOWN')`.
- **Then** `InvalidFloorError` is thrown for out-of-range or non-integer floors and `InvalidRequestError` is thrown for invalid boundary calls, leaving the elevator's state unchanged.

### 3.13 Reject unknown elevator IDs

- **Given** a controller registered with `E1`.
- **When** `selectDestination('E99', 4)` or `getElevator('E99')` is called.
- **Then** `ElevatorNotFoundError` is thrown.

### 3.14 Reject invalid configuration at construction

- **Given** invalid setup inputs (`minFloor >= maxFloor`, empty elevator array, duplicate elevator IDs, elevator starting outside its `FloorRange`, or an elevator whose `FloorRange` extends outside the building `FloorRange`).
- **When** `Elevator` or `ElevatorController` is instantiated.
- **Then** `InvalidConfigurationError` is thrown.

### 3.15 Snapshot immutability across steps

- **Given** a snapshot captured via `const before = controller.getElevator('E1')` while `E1` is at floor `0` with `Destination(3)`.
- **When** `controller.step()` runs.
- **Then** `before.currentFloor` remains `0` and `before.pendingRequests` is unchanged, while a fresh `controller.getElevator('E1')` reflects floor `1`.

### 3.16 Transfer-floor hall-call routing & per-shaft destination bounds (zoned shafts)

- **Given** a building with floors `0..20`, low-rise elevator `E1` (`0..10`) idle at floor `9`, and high-rise elevator `E2` (`10..20`) idle at floor `15`.
- **When** `requestElevator(10, 'UP')` and `requestElevator(10, 'DOWN')` are called, out-of-zone destinations `selectDestination('E1', 15)` and `selectDestination('E2', 5)` are attempted, and `step()` runs `5` times.
- **Then** `(10, UP)` is assigned to `E2` (even though `E1` is closer, because `E1` terminates at floor `10`), `(10, DOWN)` is assigned to `E1`, both out-of-zone destination calls throw `InvalidFloorError`, `E1` arrives at floor `10` on step `1`, and `E2` arrives at floor `10` on step `5`.

### 3.17 Reject unserviceable hall calls in partial-zone buildings

- **Given** a building with floors `0..10` and a single low-rise elevator `E1` (`0..5`) idle at floor `0`.
- **When** `requestElevator(8, 'DOWN')` or `requestElevator(5, 'UP')` is called.
- **Then** `InvalidRequestError` is thrown and `E1` remains `'IDLE'` at floor `0` with no pending requests.

### 3.18 Multi-zone passenger journey across a transfer floor

- **Given** a building with floors `0..20`, low-rise elevator `E1` (`0..10`) idle at floor `0`, and high-rise elevator `E2` (`10..20`) idle at floor `15`.
- **When** a passenger enters `E1` at floor `0`, selects `Destination(10)` and steps `10` times, calls `requestElevator(10, 'UP')` and steps `5` times, then enters `E2`, selects `Destination(20)`, and steps `10` times.
- **Then** `E1` delivers the passenger to transfer floor `10` and becomes `'IDLE'`, `requestElevator(10, 'UP')` assigns `E2` (even though `E1` is idle at floor `10`), `E2` arrives at floor `10` on step `5`, and `E2` delivers the passenger to floor `20` and becomes `'IDLE'`.
