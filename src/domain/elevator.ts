import { LookRouteStrategy } from '../routing/look-route-strategy';
import type { RouteStrategy } from '../routing/route-strategy';
import {
  InvalidConfigurationError,
  InvalidFloorError,
  InvalidRequestError,
} from './errors';
import type {
  CallDirection,
  Direction,
  ElevatorRequest,
  ElevatorSnapshot,
  FloorRange,
  HallCall,
} from './types';

export interface ElevatorOptions {
  readonly id: string;
  readonly initialFloor: number;
  readonly floorRange: FloorRange;
  readonly routeStrategy?: RouteStrategy;
}

export class Elevator {
  readonly id: string;
  readonly floorRange: FloorRange;

  private currentFloor: number;
  private direction: Direction = 'IDLE';
  private requests: ElevatorRequest[] = [];
  private readonly routeStrategy: RouteStrategy;

  constructor(options: ElevatorOptions) {
    if (options.id.trim().length === 0) {
      throw new InvalidConfigurationError(
        'Elevator id must be a non-empty string',
      );
    }

    const { minFloor, maxFloor } = options.floorRange;
    if (
      !Number.isInteger(minFloor) ||
      !Number.isInteger(maxFloor) ||
      minFloor >= maxFloor
    ) {
      throw new InvalidConfigurationError(
        `Invalid floor range [${minFloor}, ${maxFloor}]: minFloor and maxFloor must be integers with minFloor < maxFloor`,
      );
    }

    if (
      !Number.isInteger(options.initialFloor) ||
      options.initialFloor < minFloor ||
      options.initialFloor > maxFloor
    ) {
      throw new InvalidConfigurationError(
        `Invalid initial floor ${options.initialFloor} for range [${minFloor}, ${maxFloor}]`,
      );
    }

    this.id = options.id;
    this.floorRange = { minFloor, maxFloor };
    this.currentFloor = options.initialFloor;
    this.routeStrategy = options.routeStrategy ?? new LookRouteStrategy();
  }

  addHallCall(call: HallCall): void {
    this.assertValidFloor(call.floor);
    this.assertValidHallCallDirection(call.floor, call.direction);

    const alreadyQueued = this.requests.some(
      (request) =>
        request.type === 'HALL' &&
        request.floor === call.floor &&
        request.direction === call.direction,
    );

    if (alreadyQueued) {
      return;
    }

    this.requests.push({
      type: 'HALL',
      floor: call.floor,
      direction: call.direction,
    });
  }

  addDestination(floor: number): void {
    this.assertValidFloor(floor);

    const alreadyQueued = this.requests.some(
      (request) => request.type === 'DESTINATION' && request.floor === floor,
    );

    if (alreadyQueued) {
      return;
    }

    this.requests.push({ type: 'DESTINATION', floor });
  }

  step(): void {
    const nextRequest = this.routeStrategy.selectNextRequest(
      this.getSnapshot(),
    );

    if (nextRequest === null) {
      this.direction = 'IDLE';
      return;
    }

    if (nextRequest.floor > this.currentFloor) {
      this.direction = 'UP';
      this.currentFloor += 1;
    } else if (nextRequest.floor < this.currentFloor) {
      this.direction = 'DOWN';
      this.currentFloor -= 1;
    }

    if (this.currentFloor === nextRequest.floor) {
      this.serveCurrentFloor(nextRequest);
    }
  }

  getSnapshot(): ElevatorSnapshot {
    return {
      id: this.id,
      currentFloor: this.currentFloor,
      direction: this.direction,
      pendingRequests: this.requests.map((request) => ({ ...request })),
    };
  }

  private serveCurrentFloor(servedRequest: ElevatorRequest): void {
    this.requests = this.requests.filter(
      (request) =>
        !this.isSameRequest(request, servedRequest) &&
        !(
          request.type === 'DESTINATION' && request.floor === this.currentFloor
        ),
    );

    if (servedRequest.type === 'DESTINATION') {
      const followUp = this.routeStrategy.selectNextRequest(this.getSnapshot());
      if (followUp !== null) {
        const heading = this.getHeading(followUp);
        this.requests = this.requests.filter(
          (request) =>
            !(
              request.type === 'HALL' &&
              request.floor === this.currentFloor &&
              request.direction === heading
            ),
        );
      }
    }

    if (this.requests.length === 0) {
      this.direction = 'IDLE';
      return;
    }

    const upcoming = this.routeStrategy.selectNextRequest(this.getSnapshot());
    this.direction = upcoming === null ? 'IDLE' : this.getHeading(upcoming);
  }

  private getHeading(request: ElevatorRequest): CallDirection {
    if (request.floor > this.currentFloor) {
      return 'UP';
    }

    if (request.floor < this.currentFloor) {
      return 'DOWN';
    }

    return request.type === 'HALL' ? request.direction : 'UP';
  }

  private isSameRequest(a: ElevatorRequest, b: ElevatorRequest): boolean {
    if (a.type !== b.type || a.floor !== b.floor) {
      return false;
    }

    if (a.type === 'HALL' && b.type === 'HALL') {
      return a.direction === b.direction;
    }

    return true;
  }

  private assertValidFloor(floor: number): void {
    if (
      !Number.isInteger(floor) ||
      floor < this.floorRange.minFloor ||
      floor > this.floorRange.maxFloor
    ) {
      throw new InvalidFloorError(
        `Floor ${floor} is outside valid integer range [${this.floorRange.minFloor}, ${this.floorRange.maxFloor}]`,
      );
    }
  }

  private assertValidHallCallDirection(
    floor: number,
    direction: CallDirection,
  ): void {
    if (
      (floor === this.floorRange.maxFloor && direction === 'UP') ||
      (floor === this.floorRange.minFloor && direction === 'DOWN')
    ) {
      throw new InvalidRequestError(
        `Invalid hall call direction '${direction}' at boundary floor ${floor}`,
      );
    }
  }
}
