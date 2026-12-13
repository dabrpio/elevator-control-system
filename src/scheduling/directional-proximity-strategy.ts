import { InvalidConfigurationError } from '../domain/errors';
import type { ElevatorSnapshot, HallCall } from '../domain/types';
import type { ElevatorSchedulingStrategy } from './elevator-scheduling-strategy';

interface CandidateScore {
  readonly id: string;
  readonly tier: number;
  readonly distance: number;
  readonly pendingCount: number;
}

export class DirectionalProximityStrategy implements ElevatorSchedulingStrategy {
  selectElevator(
    hallCall: HallCall,
    elevators: readonly ElevatorSnapshot[],
  ): string {
    let best: CandidateScore | null = null;

    for (const elevator of elevators) {
      const candidate = this.score(elevator, hallCall);
      if (best === null || this.isBetter(candidate, best)) {
        best = candidate;
      }
    }

    if (best === null) {
      throw new InvalidConfigurationError(
        'Cannot select an elevator from an empty list',
      );
    }

    return best.id;
  }

  private score(
    elevator: ElevatorSnapshot,
    hallCall: HallCall,
  ): CandidateScore {
    const distance = Math.abs(elevator.currentFloor - hallCall.floor);

    return {
      id: elevator.id,
      tier: this.getTier(elevator, hallCall, distance),
      distance,
      pendingCount: elevator.pendingRequests.length,
    };
  }

  private getTier(
    elevator: ElevatorSnapshot,
    hallCall: HallCall,
    distance: number,
  ): number {
    if (this.isEnRouteAndAligned(elevator, hallCall)) {
      return 0;
    }

    if (elevator.direction === 'IDLE') {
      return distance === 0 ? 0 : 1;
    }

    return 2;
  }

  private isEnRouteAndAligned(
    elevator: ElevatorSnapshot,
    hallCall: HallCall,
  ): boolean {
    if (elevator.direction !== hallCall.direction) {
      return false;
    }

    return hallCall.direction === 'UP'
      ? elevator.currentFloor <= hallCall.floor
      : elevator.currentFloor >= hallCall.floor;
  }

  private isBetter(candidate: CandidateScore, best: CandidateScore): boolean {
    if (candidate.tier !== best.tier) {
      return candidate.tier < best.tier;
    }

    if (candidate.distance !== best.distance) {
      return candidate.distance < best.distance;
    }

    return candidate.pendingCount < best.pendingCount;
  }
}
