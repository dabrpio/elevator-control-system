import { DirectionalProximityStrategy } from '../scheduling/directional-proximity-strategy';
import type { ElevatorSchedulingStrategy } from '../scheduling/elevator-scheduling-strategy';
import type { Elevator } from './elevator';
import {
  ElevatorNotFoundError,
  InvalidConfigurationError,
  InvalidFloorError,
  InvalidRequestError,
} from './errors';
import type {
  CallDirection,
  ElevatorSnapshot,
  FloorRange,
  HallCall,
} from './types';

export interface ElevatorControllerOptions {
  readonly floorRange: FloorRange;
  readonly elevators: readonly Elevator[];
  readonly schedulingStrategy?: ElevatorSchedulingStrategy;
}

export class ElevatorController {
  private readonly floorRange: FloorRange;
  private readonly elevators: Map<string, Elevator>;
  private readonly schedulingStrategy: ElevatorSchedulingStrategy;

  constructor(options: ElevatorControllerOptions) {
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

    if (options.elevators.length === 0) {
      throw new InvalidConfigurationError(
        'ElevatorController requires at least one elevator',
      );
    }

    this.floorRange = { minFloor, maxFloor };
    this.schedulingStrategy =
      options.schedulingStrategy ?? new DirectionalProximityStrategy();
    this.elevators = new Map<string, Elevator>();

    for (const elevator of options.elevators) {
      if (this.elevators.has(elevator.id)) {
        throw new InvalidConfigurationError(
          `Duplicate elevator id '${elevator.id}'`,
        );
      }

      if (
        elevator.floorRange.minFloor < minFloor ||
        elevator.floorRange.maxFloor > maxFloor
      ) {
        throw new InvalidConfigurationError(
          `Elevator '${elevator.id}' floor range [${elevator.floorRange.minFloor}, ${elevator.floorRange.maxFloor}] extends outside building range [${minFloor}, ${maxFloor}]`,
        );
      }

      this.elevators.set(elevator.id, elevator);
    }
  }

  requestElevator(floor: number, direction: CallDirection): string {
    this.assertValidFloor(floor);
    this.assertValidHallCallDirection(floor, direction);

    const existingElevatorId = this.findAssignedElevatorForHallCall(
      floor,
      direction,
    );
    if (existingElevatorId !== null) {
      return existingElevatorId;
    }

    const eligibleSnapshots = this.getEligibleElevators(floor, direction).map(
      (elevator) => elevator.getSnapshot(),
    );
    if (eligibleSnapshots.length === 0) {
      throw new InvalidRequestError(
        `No elevator serves hall call at floor ${floor} going '${direction}'`,
      );
    }

    const hallCall: HallCall = { type: 'HALL', floor, direction };
    const selectedId = this.schedulingStrategy.selectElevator(
      hallCall,
      eligibleSnapshots,
    );

    const elevator = this.getElevatorEntity(selectedId);
    elevator.addHallCall(hallCall);

    return selectedId;
  }

  selectDestination(elevatorId: string, floor: number): void {
    const elevator = this.getElevatorEntity(elevatorId);
    elevator.addDestination(floor);
  }

  step(): void {
    for (const elevator of this.elevators.values()) {
      elevator.step();
    }
  }

  getElevators(): readonly ElevatorSnapshot[] {
    return Array.from(this.elevators.values(), (elevator) =>
      elevator.getSnapshot(),
    );
  }

  getElevator(elevatorId: string): ElevatorSnapshot {
    return this.getElevatorEntity(elevatorId).getSnapshot();
  }

  private getElevatorEntity(elevatorId: string): Elevator {
    const elevator = this.elevators.get(elevatorId);
    if (elevator === undefined) {
      throw new ElevatorNotFoundError(`Elevator '${elevatorId}' not found`);
    }

    return elevator;
  }

  private getEligibleElevators(
    floor: number,
    direction: CallDirection,
  ): Elevator[] {
    const eligible: Elevator[] = [];
    for (const elevator of this.elevators.values()) {
      if (this.canServeHallCall(elevator, floor, direction)) {
        eligible.push(elevator);
      }
    }

    return eligible;
  }

  private canServeHallCall(
    elevator: Elevator,
    floor: number,
    direction: CallDirection,
  ): boolean {
    const { minFloor, maxFloor } = elevator.floorRange;
    if (floor < minFloor || floor > maxFloor) {
      return false;
    }

    if (floor === maxFloor && direction === 'UP') {
      return false;
    }

    if (floor === minFloor && direction === 'DOWN') {
      return false;
    }

    return true;
  }

  private findAssignedElevatorForHallCall(
    floor: number,
    direction: CallDirection,
  ): string | null {
    for (const elevator of this.elevators.values()) {
      const hasMatchingCall = elevator
        .getSnapshot()
        .pendingRequests.some(
          (request) =>
            request.type === 'HALL' &&
            request.floor === floor &&
            request.direction === direction,
        );

      if (hasMatchingCall) {
        return elevator.id;
      }
    }

    return null;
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
