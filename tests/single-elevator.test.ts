import { describe, expect, it } from 'vitest';
import {
  Elevator,
  ElevatorController,
  FifoRouteStrategy,
  LookRouteStrategy,
} from '../src';
import type { ElevatorSnapshot, FloorRange, RouteStrategy } from '../src';

const DEFAULT_FLOOR_RANGE: FloorRange = { minFloor: 0, maxFloor: 10 };

function createSingleElevatorController(options?: {
  initialFloor?: number;
  floorRange?: FloorRange;
  routeStrategy?: RouteStrategy;
}): ElevatorController {
  const floorRange = options?.floorRange ?? DEFAULT_FLOOR_RANGE;
  const elevatorOptions = {
    id: 'E1',
    initialFloor: options?.initialFloor ?? 0,
    floorRange,
    ...(options?.routeStrategy !== undefined
      ? { routeStrategy: options.routeStrategy }
      : {}),
  };

  return new ElevatorController({
    floorRange,
    elevators: [new Elevator(elevatorOptions)],
  });
}

function stepTimes(controller: ElevatorController, steps: number): void {
  for (let i = 0; i < steps; i += 1) {
    controller.step();
  }
}

describe('Single Elevator & Routing', () => {
  it('1.1 serves a single hall call from idle', () => {
    const controller = createSingleElevatorController();

    const assignedId = controller.requestElevator(3, 'UP');
    expect(assignedId).toBe('E1');

    controller.step();
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 1,
      direction: 'UP',
      pendingRequests: [{ type: 'HALL', floor: 3, direction: 'UP' }],
    });

    controller.step();
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 2,
      direction: 'UP',
      pendingRequests: [{ type: 'HALL', floor: 3, direction: 'UP' }],
    });

    controller.step();
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.2 completes a passenger trip (hall call followed by destination)', () => {
    const controller = createSingleElevatorController();

    controller.requestElevator(3, 'UP');
    stepTimes(controller, 3);
    expect(controller.getElevator('E1').currentFloor).toBe(3);

    controller.selectDestination('E1', 7);

    const visitedFloors: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      controller.step();
      visitedFloors.push(controller.getElevator('E1').currentFloor);
    }

    expect(visitedFloors).toEqual([4, 5, 6, 7]);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 7,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.3 serves an aligned hall call en route with LookRouteStrategy', () => {
    const controller = createSingleElevatorController();

    controller.selectDestination('E1', 8);
    stepTimes(controller, 2);
    expect(controller.getElevator('E1')).toMatchObject({
      currentFloor: 2,
      direction: 'UP',
    });

    controller.requestElevator(5, 'UP');

    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 8 }],
    });

    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 8,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.4 skips an opposite-direction hall call until the return sweep with LookRouteStrategy', () => {
    const controller = createSingleElevatorController();

    controller.selectDestination('E1', 8);
    controller.requestElevator(5, 'DOWN');

    stepTimes(controller, 5);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [
        { type: 'DESTINATION', floor: 8 },
        { type: 'HALL', floor: 5, direction: 'DOWN' },
      ],
    });

    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 8,
      direction: 'DOWN',
      pendingRequests: [{ type: 'HALL', floor: 5, direction: 'DOWN' }],
    });

    stepTimes(controller, 3);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.5 turns around at the furthest opposite-direction hall call ahead with LookRouteStrategy', () => {
    const controller = createSingleElevatorController();

    controller.requestElevator(5, 'DOWN');
    controller.requestElevator(7, 'DOWN');

    stepTimes(controller, 5);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [
        { type: 'HALL', floor: 5, direction: 'DOWN' },
        { type: 'HALL', floor: 7, direction: 'DOWN' },
      ],
    });

    stepTimes(controller, 2);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 7,
      direction: 'DOWN',
      pendingRequests: [{ type: 'HALL', floor: 5, direction: 'DOWN' }],
    });

    stepTimes(controller, 2);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.6 swaps LookRouteStrategy and FifoRouteStrategy on identical inputs', () => {
    const lookController = createSingleElevatorController({
      routeStrategy: new LookRouteStrategy(),
    });
    const fifoController = createSingleElevatorController({
      routeStrategy: new FifoRouteStrategy(),
    });

    for (const controller of [lookController, fifoController]) {
      controller.selectDestination('E1', 8);
      controller.requestElevator(3, 'UP');
      controller.selectDestination('E1', 5);
    }

    stepTimes(lookController, 3);
    expect(lookController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'UP',
      pendingRequests: [
        { type: 'DESTINATION', floor: 8 },
        { type: 'DESTINATION', floor: 5 },
      ],
    });

    stepTimes(lookController, 2);
    expect(lookController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 8 }],
    });

    stepTimes(lookController, 3);
    expect(lookController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 8,
      direction: 'IDLE',
      pendingRequests: [],
    });

    stepTimes(fifoController, 3);
    expect(fifoController.getElevator('E1').currentFloor).toBe(3);
    expect(fifoController.getElevator('E1').pendingRequests).toHaveLength(3);

    stepTimes(fifoController, 2);
    expect(fifoController.getElevator('E1').currentFloor).toBe(5);
    expect(fifoController.getElevator('E1').pendingRequests).toHaveLength(3);

    stepTimes(fifoController, 3);
    expect(fifoController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 8,
      direction: 'DOWN',
      pendingRequests: [
        { type: 'HALL', floor: 3, direction: 'UP' },
        { type: 'DESTINATION', floor: 5 },
      ],
    });

    stepTimes(fifoController, 5);
    expect(fifoController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 5 }],
    });

    stepTimes(fifoController, 2);
    expect(fifoController.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.7 serves an opposite-direction hall call with FifoRouteStrategy without stalling or dropping calls', () => {
    const controller = createSingleElevatorController({
      initialFloor: 5,
      routeStrategy: new FifoRouteStrategy(),
    });

    controller.requestElevator(3, 'UP');
    controller.selectDestination('E1', 5);
    controller.requestElevator(3, 'DOWN');

    stepTimes(controller, 2);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'UP',
      pendingRequests: [
        { type: 'DESTINATION', floor: 5 },
        { type: 'HALL', floor: 3, direction: 'DOWN' },
      ],
    });

    stepTimes(controller, 2);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 5,
      direction: 'DOWN',
      pendingRequests: [{ type: 'HALL', floor: 3, direction: 'DOWN' }],
    });

    stepTimes(controller, 2);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 3,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.8 finishes the upward sweep before serving a lower destination selected after pickup', () => {
    const controller = createSingleElevatorController();

    controller.selectDestination('E1', 8);
    stepTimes(controller, 2);
    controller.requestElevator(4, 'UP');
    stepTimes(controller, 2);

    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 4,
      direction: 'UP',
      pendingRequests: [{ type: 'DESTINATION', floor: 8 }],
    });

    controller.selectDestination('E1', 1);

    stepTimes(controller, 4);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 8,
      direction: 'DOWN',
      pendingRequests: [{ type: 'DESTINATION', floor: 1 }],
    });

    stepTimes(controller, 7);
    expect(controller.getElevator('E1')).toEqual({
      id: 'E1',
      currentFloor: 1,
      direction: 'IDLE',
      pendingRequests: [],
    });
  });

  it('1.9 unit-tests LookRouteStrategy directly with plain ElevatorSnapshot literals', () => {
    const strategy = new LookRouteStrategy();

    const firstSnapshot: ElevatorSnapshot = {
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [
        { type: 'DESTINATION', floor: 3 },
        { type: 'DESTINATION', floor: 7 },
      ],
    };
    const reversedSnapshot: ElevatorSnapshot = {
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [
        { type: 'DESTINATION', floor: 7 },
        { type: 'DESTINATION', floor: 3 },
      ],
    };
    const emptySnapshot: ElevatorSnapshot = {
      id: 'E1',
      currentFloor: 5,
      direction: 'IDLE',
      pendingRequests: [],
    };

    expect(strategy.selectNextRequest(firstSnapshot)).toEqual({
      type: 'DESTINATION',
      floor: 3,
    });
    expect(strategy.selectNextRequest(reversedSnapshot)).toEqual({
      type: 'DESTINATION',
      floor: 7,
    });
    expect(strategy.selectNextRequest(emptySnapshot)).toBeNull();
  });
});
