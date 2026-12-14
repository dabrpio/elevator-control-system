import { describe, expect, it } from 'vitest';
import {
  DirectionalProximityStrategy,
  Elevator,
  ElevatorController,
  ElevatorNotFoundError,
  InvalidConfigurationError,
  InvalidFloorError,
  InvalidRequestError,
  NearestElevatorStrategy,
} from '../src';
import type { ElevatorSchedulingStrategy, FloorRange } from '../src';

const DEFAULT_FLOOR_RANGE: FloorRange = { minFloor: 0, maxFloor: 10 };

function createController(
  floorsById: ReadonlyArray<readonly [string, number]>,
  floorRange: FloorRange = DEFAULT_FLOOR_RANGE,
  schedulingStrategy?: ElevatorSchedulingStrategy,
): ElevatorController {
  return new ElevatorController({
    floorRange,
    elevators: floorsById.map(
      ([id, initialFloor]) =>
        new Elevator({
          id,
          initialFloor,
          floorRange,
        }),
    ),
    ...(schedulingStrategy !== undefined ? { schedulingStrategy } : {}),
  });
}

function stepTimes(controller: ElevatorController, steps: number): void {
  for (let i = 0; i < steps; i += 1) {
    controller.step();
  }
}

describe('Invariants & Edge Cases', () => {
  it('3.1 handles simultaneous UP and DOWN hall calls on the same floor across multiple elevators', () => {
    const controller = createController([
      ['E1', 0],
      ['E2', 10],
    ]);

    controller.selectDestination('E1', 9);
    controller.selectDestination('E2', 1);
    controller.step();

    expect(controller.requestElevator(5, 'UP')).toBe('E1');
    expect(controller.requestElevator(5, 'DOWN')).toBe('E2');

    stepTimes(controller, 4);

    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 9 }],
    });
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 5,
      direction: 'DOWN',
      pendingRequests: [{ type: 'DESTINATION', floor: 1 }],
    });
  });

  it('3.2 handles simultaneous UP and DOWN hall calls on the same floor with a single elevator', () => {
    const controller = createController([['E1', 0]]);

    controller.selectDestination('E1', 9);
    controller.requestElevator(5, 'UP');
    controller.requestElevator(5, 'DOWN');

    stepTimes(controller, 5);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [
        { type: 'DESTINATION', floor: 9 },
        { type: 'HALL', floor: 5, direction: 'DOWN' },
      ],
    });

    stepTimes(controller, 4);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 9,
      direction: 'DOWN',
      pendingRequests: [{ type: 'HALL', floor: 5, direction: 'DOWN' }],
    });

    stepTimes(controller, 4);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.3 handles turnaround stops with waiting hall calls at the sweep end', () => {
    const caseAController = createController([['E1', 3]]);
    caseAController.selectDestination('E1', 7);
    caseAController.step();
    caseAController.selectDestination('E1', 2);
    caseAController.requestElevator(7, 'DOWN');

    stepTimes(caseAController, 3);
    expect(caseAController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 7,
      direction: 'DOWN',
      pendingRequests: [{ type: 'DESTINATION', floor: 2 }],
    });

    stepTimes(caseAController, 5);
    expect(caseAController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 2,
      direction: 'IDLE',
      pendingRequests: [],
    });

    const caseBController = createController([['E1', 3]]);
    caseBController.selectDestination('E1', 7);
    caseBController.step();
    caseBController.requestElevator(7, 'UP');
    caseBController.requestElevator(7, 'DOWN');

    stepTimes(caseBController, 3);
    expect(caseBController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 7,
      direction: 'DOWN',
      pendingRequests: [{ type: 'HALL', floor: 7, direction: 'DOWN' }],
    });

    caseBController.step();
    expect(caseBController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 7,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.4 deduplicates active hall calls building-wide', () => {
    const controller = createController([
      ['E1', 0],
      ['E2', 10],
    ]);

    expect(controller.requestElevator(3, 'UP')).toBe('E1');
    expect(controller.requestElevator(3, 'UP')).toBe('E1');

    expect(controller.getElevator('E1').pendingRequests).toEqual([
      { type: 'HALL', floor: 3, direction: 'UP' },
    ]);
    expect(controller.getElevator('E2').pendingRequests).toEqual([]);
  });

  it('3.5 allows re-requesting a hall call after it has been served', () => {
    const controller = createController([
      ['E1', 0],
      ['E2', 10],
    ]);

    expect(controller.requestElevator(3, 'UP')).toBe('E1');
    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });

    expect(controller.requestElevator(3, 'UP')).toBe('E1');
    expect(controller.getElevator('E1').pendingRequests).toEqual([
      { type: 'HALL', floor: 3, direction: 'UP' },
    ]);

    controller.step();
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.6 deduplicates destinations per elevator', () => {
    const controller = createController([['E1', 0]]);

    controller.selectDestination('E1', 5);
    controller.selectDestination('E1', 5);

    expect(controller.getElevator('E1').pendingRequests).toEqual([
      { type: 'DESTINATION', floor: 5 },
    ]);
  });

  it('3.7 serves current-floor requests on the next step() without moving', () => {
    const hallCallController = createController([['E1', 3]]);
    hallCallController.requestElevator(3, 'UP');
    expect(hallCallController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [{ type: 'HALL', floor: 3, direction: 'UP' }],
    });

    hallCallController.step();
    expect(hallCallController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });

    const destinationController = createController([['E1', 3]]);
    destinationController.selectDestination('E1', 3);
    expect(destinationController.getElevator('E1').pendingRequests).toEqual([
      { type: 'DESTINATION', floor: 3 },
    ]);

    destinationController.step();
    expect(destinationController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.8 treats stepping an idle elevator with no pending requests as a no-op', () => {
    const controller = createController([['E1', 3]]);

    controller.step();

    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.9 supports negative basement floor ranges', () => {
    const controller = createController([['E1', 0]], {
      minFloor: -2,
      maxFloor: 5,
    });

    controller.requestElevator(-2, 'UP');

    controller.step();
    expect(controller.getElevator('E1').currentFloor).toBe(-1);

    controller.step();
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: -2,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.10 rejects invalid boundary hall-call directions without changing state', () => {
    const controller = createController([['E1', 0]]);

    expect(() => controller.requestElevator(10, 'UP')).toThrow(
      InvalidRequestError,
    );
    expect(() => controller.requestElevator(0, 'DOWN')).toThrow(
      InvalidRequestError,
    );

    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 0,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.11 rejects out-of-range and non-integer floors', () => {
    const controller = createController([['E1', 0]]);

    expect(() => controller.requestElevator(-1, 'UP')).toThrow(
      InvalidFloorError,
    );
    expect(() => controller.requestElevator(11, 'DOWN')).toThrow(
      InvalidFloorError,
    );
    expect(() => controller.selectDestination('E1', 12)).toThrow(
      InvalidFloorError,
    );
    expect(() => controller.selectDestination('E1', 3.5)).toThrow(
      InvalidFloorError,
    );
  });

  it('3.12 enforces floor and hall-call invariants on standalone Elevator instances', () => {
    const elevator = new Elevator({
      id: 'E1',
      initialFloor: 0,
      floorRange: DEFAULT_FLOOR_RANGE,
    });

    expect(() => elevator.addDestination(-1)).toThrow(InvalidFloorError);
    expect(() => elevator.addDestination(11)).toThrow(InvalidFloorError);
    expect(() => elevator.addDestination(2.5)).toThrow(InvalidFloorError);
    expect(() =>
      elevator.addHallCall({ type: 'HALL', floor: 11, direction: 'DOWN' }),
    ).toThrow(InvalidFloorError);
    expect(() =>
      elevator.addHallCall({ type: 'HALL', floor: 10, direction: 'UP' }),
    ).toThrow(InvalidRequestError);
    expect(() =>
      elevator.addHallCall({ type: 'HALL', floor: 0, direction: 'DOWN' }),
    ).toThrow(InvalidRequestError);

    expect(elevator.getSnapshot()).toEqual({
      id: 'E1',
      currentFloor: 0,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.13 rejects unknown elevator IDs', () => {
    const controller = createController([['E1', 0]]);

    expect(() => controller.selectDestination('E99', 4)).toThrow(
      ElevatorNotFoundError,
    );
    expect(() => controller.getElevator('E99')).toThrow(ElevatorNotFoundError);
  });

  it('3.14 rejects invalid configurations at construction', () => {
    expect(
      () =>
        new Elevator({
          id: '   ',
          initialFloor: 0,
          floorRange: DEFAULT_FLOOR_RANGE,
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new Elevator({
          id: 'E1',
          initialFloor: 5,
          floorRange: { minFloor: 5, maxFloor: 5 },
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new Elevator({
          id: 'E1',
          initialFloor: 5,
          floorRange: { minFloor: 6, maxFloor: 5 },
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new Elevator({
          id: 'E1',
          initialFloor: 11,
          floorRange: DEFAULT_FLOOR_RANGE,
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new Elevator({
          id: 'E1',
          initialFloor: 1.5,
          floorRange: DEFAULT_FLOOR_RANGE,
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new ElevatorController({
          floorRange: DEFAULT_FLOOR_RANGE,
          elevators: [],
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new ElevatorController({
          floorRange: { minFloor: 10, maxFloor: 0 },
          elevators: [
            new Elevator({
              id: 'E1',
              initialFloor: 0,
              floorRange: DEFAULT_FLOOR_RANGE,
            }),
          ],
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new ElevatorController({
          floorRange: DEFAULT_FLOOR_RANGE,
          elevators: [
            new Elevator({
              id: 'E1',
              initialFloor: 0,
              floorRange: DEFAULT_FLOOR_RANGE,
            }),
            new Elevator({
              id: 'E1',
              initialFloor: 5,
              floorRange: DEFAULT_FLOOR_RANGE,
            }),
          ],
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new ElevatorController({
          floorRange: DEFAULT_FLOOR_RANGE,
          elevators: [
            new Elevator({
              id: 'E1',
              initialFloor: 0,
              floorRange: { minFloor: -1, maxFloor: 10 },
            }),
          ],
        }),
    ).toThrow(InvalidConfigurationError);

    expect(
      () =>
        new ElevatorController({
          floorRange: DEFAULT_FLOOR_RANGE,
          elevators: [
            new Elevator({
              id: 'E1',
              initialFloor: 0,
              floorRange: { minFloor: 0, maxFloor: 11 },
            }),
          ],
        }),
    ).toThrow(InvalidConfigurationError);
  });

  it('3.15 preserves snapshot immutability across steps', () => {
    const controller = createController([['E1', 0]]);
    controller.selectDestination('E1', 3);

    const before = controller.getElevator('E1');
    controller.step();
    const after = controller.getElevator('E1');

    expect(before).toEqual({
      id: 'E1',
      currentFloor: 0,
      direction: 'IDLE',
      pendingRequests: [{ type: 'DESTINATION', floor: 3 }],
    });
    expect(after).toEqual({
      id: 'E1',
      currentFloor: 1,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 3 }],
    });
  });

  it('3.16 routes transfer-floor hall calls by shaft eligibility and enforces per-shaft destination bounds', () => {
    const controller = new ElevatorController({
      floorRange: { minFloor: 0, maxFloor: 20 },
      elevators: [
        new Elevator({
          id: 'E1',
          initialFloor: 9,
          floorRange: { minFloor: 0, maxFloor: 10 },
        }),
        new Elevator({
          id: 'E2',
          initialFloor: 15,
          floorRange: { minFloor: 10, maxFloor: 20 },
        }),
      ],
    });

    expect(controller.requestElevator(10, 'UP')).toBe('E2');
    expect(controller.requestElevator(10, 'DOWN')).toBe('E1');
    expect(() => controller.selectDestination('E1', 15)).toThrow(
      InvalidFloorError,
    );
    expect(() => controller.selectDestination('E2', 5)).toThrow(
      InvalidFloorError,
    );

    stepTimes(controller, 1);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 10,
      direction: 'IDLE',
      pendingRequests: [],
    });

    stepTimes(controller, 4);
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 10,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.17 rejects unserviceable hall calls when no elevator shaft covers the floor or direction', () => {
    const controller = new ElevatorController({
      floorRange: DEFAULT_FLOOR_RANGE,
      elevators: [
        new Elevator({
          id: 'E1',
          initialFloor: 0,
          floorRange: { minFloor: 0, maxFloor: 5 },
        }),
      ],
    });

    expect(() => controller.requestElevator(8, 'DOWN')).toThrow(
      InvalidRequestError,
    );
    expect(() => controller.requestElevator(5, 'UP')).toThrow(
      InvalidRequestError,
    );

    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 0,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('3.18 completes a multi-zone passenger journey across a transfer floor', () => {
    const controller = new ElevatorController({
      floorRange: { minFloor: 0, maxFloor: 20 },
      elevators: [
        new Elevator({
          id: 'E1',
          initialFloor: 0,
          floorRange: { minFloor: 0, maxFloor: 10 },
        }),
        new Elevator({
          id: 'E2',
          initialFloor: 15,
          floorRange: { minFloor: 10, maxFloor: 20 },
        }),
      ],
    });

    controller.selectDestination('E1', 10);
    stepTimes(controller, 10);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 10,
      direction: 'IDLE',
      pendingRequests: [],
    });

    const assignedId = controller.requestElevator(10, 'UP');
    expect(assignedId).toBe('E2');

    stepTimes(controller, 5);
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 10,
      direction: 'IDLE',
      pendingRequests: [],
    });

    controller.selectDestination('E2', 20);
    stepTimes(controller, 10);
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 20,
      direction: 'IDLE',
      pendingRequests: [],
    });
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 10,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('guards against empty elevator lists in scheduling strategies and unknown IDs returned by custom strategies', () => {
    const hallCall = { type: 'HALL', floor: 3, direction: 'UP' } as const;

    expect(() =>
      new DirectionalProximityStrategy().selectElevator(hallCall, []),
    ).toThrow(InvalidConfigurationError);
    expect(() =>
      new NearestElevatorStrategy().selectElevator(hallCall, []),
    ).toThrow(InvalidConfigurationError);

    const faultyStrategy: ElevatorSchedulingStrategy = {
      selectElevator: () => 'UNKNOWN',
    };
    const controller = createController(
      [['E1', 0]],
      DEFAULT_FLOOR_RANGE,
      faultyStrategy,
    );

    expect(() => controller.requestElevator(3, 'UP')).toThrow(
      ElevatorNotFoundError,
    );
  });
});
