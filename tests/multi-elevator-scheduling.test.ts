import { describe, expect, it } from 'vitest';
import {
  DirectionalProximityStrategy,
  Elevator,
  ElevatorController,
  NearestElevatorStrategy,
} from '../src';
import type {
  ElevatorSchedulingStrategy,
  ElevatorSnapshot,
  FloorRange,
  HallCall,
} from '../src';

const DEFAULT_FLOOR_RANGE: FloorRange = { minFloor: 0, maxFloor: 10 };

function createController(
  floorsById: ReadonlyArray<readonly [string, number]>,
  schedulingStrategy?: ElevatorSchedulingStrategy,
): ElevatorController {
  return new ElevatorController({
    floorRange: DEFAULT_FLOOR_RANGE,
    elevators: floorsById.map(
      ([id, initialFloor]) =>
        new Elevator({
          id,
          initialFloor,
          floorRange: DEFAULT_FLOOR_RANGE,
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

describe('Multi-Elevator Dispatch & Scheduling', () => {
  it('2.1 selects the nearest idle elevator', () => {
    const controller = createController([
      ['E1', 0],
      ['E2', 8],
    ]);

    const assignedId = controller.requestElevator(6, 'DOWN');
    expect(assignedId).toBe('E2');

    stepTimes(controller, 2);

    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 6,
      direction: 'IDLE',
      pendingRequests: [],
    });
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 0,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('2.2 prefers an elevator already heading toward the call in the same direction', () => {
    const controller = createController([
      ['E1', 1],
      ['E2', 8],
    ]);

    controller.selectDestination('E1', 9);
    controller.step();
    expect(controller.getElevator('E1')).toMatchObject({
      currentFloor: 2,
      direction: 'UP',
    });

    const assignedId = controller.requestElevator(5, 'UP');
    expect(assignedId).toBe('E1');

    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 9 }],
    });

    stepTimes(controller, 4);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 9,
      direction: 'IDLE',
      pendingRequests: [],
    });
    expect(controller.getElevator('E2').currentFloor).toBe(8);
  });

  it('2.3 prefers an idle elevator over a closer elevator moving in the opposite direction', () => {
    const controller = createController([
      ['E1', 3],
      ['E2', 7],
    ]);

    controller.selectDestination('E1', 10);
    controller.step();
    expect(controller.getElevator('E1')).toMatchObject({
      currentFloor: 4,
      direction: 'UP',
    });

    const assignedId = controller.requestElevator(5, 'DOWN');
    expect(assignedId).toBe('E2');
  });

  it('2.4 prefers an idle elevator already at the call floor', () => {
    const controller = createController([
      ['E1', 1],
      ['E2', 5],
    ]);

    controller.selectDestination('E1', 8);
    controller.step();

    const assignedId = controller.requestElevator(5, 'UP');
    expect(assignedId).toBe('E2');

    controller.step();
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('2.5 assigns to the best candidate when all elevators are busy', () => {
    const controller = createController([
      ['E1', 2],
      ['E2', 8],
    ]);

    controller.selectDestination('E1', 6);
    controller.selectDestination('E2', 4);
    controller.step();

    expect(controller.getElevator('E1')).toMatchObject({
      currentFloor: 3,
      direction: 'UP',
    });
    expect(controller.getElevator('E2')).toMatchObject({
      currentFloor: 7,
      direction: 'DOWN',
    });

    const assignedId = controller.requestElevator(8, 'DOWN');
    expect(assignedId).toBe('E2');

    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 6,
      direction: 'IDLE',
      pendingRequests: [],
    });
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 4,
      direction: 'UP',
      pendingRequests: [{ type: 'HALL', floor: 8, direction: 'DOWN' }],
    });

    stepTimes(controller, 4);
    expect(controller.getElevator('E2')).toEqual({
      id: 'E2',
      currentFloor: 8,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('2.6 swaps DirectionalProximityStrategy and NearestElevatorStrategy on identical setups', () => {
    const directionalController = createController(
      [
        ['E1', 3],
        ['E2', 7],
      ],
      new DirectionalProximityStrategy(),
    );
    const nearestController = createController(
      [
        ['E1', 3],
        ['E2', 7],
      ],
      new NearestElevatorStrategy(),
    );

    for (const controller of [directionalController, nearestController]) {
      controller.selectDestination('E1', 10);
      controller.step();
    }

    expect(directionalController.requestElevator(5, 'DOWN')).toBe('E2');
    expect(nearestController.requestElevator(5, 'DOWN')).toBe('E1');
  });

  it('2.7 breaks ties deterministically by registration order', () => {
    const controller = createController([
      ['E1', 2],
      ['E2', 8],
    ]);

    expect(controller.requestElevator(5, 'UP')).toBe('E1');
  });

  it('2.8 advances multiple elevators in lockstep on each step()', () => {
    const controller = createController([
      ['E1', 0],
      ['E2', 10],
    ]);

    controller.selectDestination('E1', 4);
    controller.selectDestination('E2', 6);

    const e1Floors: number[] = [];
    const e2Floors: number[] = [];

    for (let i = 0; i < 4; i += 1) {
      controller.step();
      e1Floors.push(controller.getElevator('E1').currentFloor);
      e2Floors.push(controller.getElevator('E2').currentFloor);
    }

    expect(e1Floors).toEqual([1, 2, 3, 4]);
    expect(e2Floors).toEqual([9, 8, 7, 6]);
    expect(controller.getElevator('E1').direction).toBe('IDLE');
    expect(controller.getElevator('E2').direction).toBe('IDLE');
  });

  it('2.9 unit-tests DirectionalProximityStrategy and NearestElevatorStrategy directly with plain snapshots', () => {
    const directional = new DirectionalProximityStrategy();
    const nearest = new NearestElevatorStrategy();
    const hallCall: HallCall = { type: 'HALL', floor: 5, direction: 'UP' };

    const tier1BoundarySnapshots: readonly ElevatorSnapshot[] = [
      {
        id: 'E1',
        currentFloor: 5,
        direction: 'UP',
        pendingRequests: [{ type: 'DESTINATION', floor: 9 }],
      },
      {
        id: 'E2',
        currentFloor: 8,
        direction: 'IDLE',
        pendingRequests: [],
      },
    ];
    expect(directional.selectElevator(hallCall, tier1BoundarySnapshots)).toBe(
      'E1',
    );

    const pendingTieBreakSnapshots: readonly ElevatorSnapshot[] = [
      {
        id: 'E1',
        currentFloor: 2,
        direction: 'UP',
        pendingRequests: [
          { type: 'DESTINATION', floor: 6 },
          { type: 'DESTINATION', floor: 9 },
        ],
      },
      {
        id: 'E2',
        currentFloor: 2,
        direction: 'UP',
        pendingRequests: [{ type: 'DESTINATION', floor: 8 }],
      },
    ];
    expect(directional.selectElevator(hallCall, pendingTieBreakSnapshots)).toBe(
      'E2',
    );
    expect(nearest.selectElevator(hallCall, pendingTieBreakSnapshots)).toBe(
      'E1',
    );
  });
});
