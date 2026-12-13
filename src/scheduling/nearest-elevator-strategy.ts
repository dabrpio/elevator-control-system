import { InvalidConfigurationError } from '../domain/errors';
import type { ElevatorSnapshot, HallCall } from '../domain/types';
import type { ElevatorSchedulingStrategy } from './elevator-scheduling-strategy';

export class NearestElevatorStrategy implements ElevatorSchedulingStrategy {
  selectElevator(
    hallCall: HallCall,
    elevators: readonly ElevatorSnapshot[],
  ): string {
    let bestId: string | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const elevator of elevators) {
      const distance = Math.abs(elevator.currentFloor - hallCall.floor);
      if (distance < bestDistance) {
        bestId = elevator.id;
        bestDistance = distance;
      }
    }

    if (bestId === null) {
      throw new InvalidConfigurationError(
        'Cannot select an elevator from an empty list',
      );
    }

    return bestId;
  }
}
