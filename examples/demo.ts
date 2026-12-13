import {
  DirectionalProximityStrategy,
  Elevator,
  ElevatorController,
  LookRouteStrategy,
} from '../src';
import type {
  CallDirection,
  ElevatorRequest,
  ElevatorSnapshot,
  FloorRange,
} from '../src';

const floorRange: FloorRange = { minFloor: 0, maxFloor: 10 };
const maxSteps = 30;

const schedulingStrategy = new DirectionalProximityStrategy();
const elevators = [
  new Elevator({
    id: 'E1',
    initialFloor: 0,
    floorRange,
    routeStrategy: new LookRouteStrategy(),
  }),
  new Elevator({
    id: 'E2',
    initialFloor: 8,
    floorRange,
    routeStrategy: new LookRouteStrategy(),
  }),
];

const controller = new ElevatorController({
  floorRange,
  elevators,
  schedulingStrategy,
});

let tick = 0;

function formatRequest(request: ElevatorRequest): string {
  return request.type === 'HALL'
    ? `HALL(${request.floor} ${request.direction})`
    : `DEST(${request.floor})`;
}

function formatElevator(snapshot: ElevatorSnapshot): string {
  const queue = snapshot.pendingRequests.map(formatRequest).join(', ');
  return `${snapshot.id}: floor ${snapshot.currentFloor} (${snapshot.direction}) [${queue}]`;
}

function printState(): void {
  const summary = controller.getElevators().map(formatElevator).join(' | ');
  console.log(`[Tick ${tick}] ${summary}`);
}

function requestElevator(floor: number, direction: CallDirection): string {
  const assignedId = controller.requestElevator(floor, direction);
  console.log(
    `> requestElevator(${floor}, ${direction}) -> assigned to ${assignedId}`,
  );
  return assignedId;
}

function selectDestination(elevatorId: string, floor: number): void {
  controller.selectDestination(elevatorId, floor);
  console.log(`> selectDestination(${elevatorId}, ${floor})`);
}

function stepTimes(count: number): void {
  for (let i = 0; i < count; i += 1) {
    controller.step();
    tick += 1;
    printState();
  }
}

function stepUntilIdle(limit: number): void {
  let stepsTaken = 0;

  while (
    controller
      .getElevators()
      .some((elevator) => elevator.pendingRequests.length > 0)
  ) {
    if (stepsTaken >= limit) {
      throw new Error(`Simulation did not reach idle within ${limit} steps`);
    }

    controller.step();
    tick += 1;
    stepsTaken += 1;
    printState();
  }
}

// --- Demo scenario ---
console.log('=== Elevator Control System Demo ===');
console.log(`Floors: ${floorRange.minFloor}..${floorRange.maxFloor}`);
console.log(`Scheduling: ${schedulingStrategy.constructor.name}\n`);

printState();

selectDestination('E1', 8);
stepTimes(2);

requestElevator(5, 'UP');
requestElevator(6, 'DOWN');

stepUntilIdle(maxSteps);
