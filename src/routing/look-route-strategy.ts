import type {
  CallDirection,
  ElevatorRequest,
  ElevatorSnapshot,
} from '../domain/types';
import type { RouteStrategy } from './route-strategy';

export class LookRouteStrategy implements RouteStrategy {
  selectNextRequest(elevator: ElevatorSnapshot): ElevatorRequest | null {
    if (elevator.pendingRequests.length === 0) {
      return null;
    }

    const sweepDirection = this.resolveSweepDirection(elevator);

    return (
      this.selectInDirection(elevator, sweepDirection) ??
      this.selectInDirection(elevator, this.oppositeDirection(sweepDirection))
    );
  }

  private resolveSweepDirection(elevator: ElevatorSnapshot): CallDirection {
    if (elevator.direction !== 'IDLE') {
      return elevator.direction;
    }

    let closest: ElevatorRequest | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;

    for (const request of elevator.pendingRequests) {
      const distance = Math.abs(request.floor - elevator.currentFloor);
      if (distance < closestDistance) {
        closest = request;
        closestDistance = distance;
      }
    }

    if (closest === null) {
      return 'UP';
    }

    if (closest.floor > elevator.currentFloor) {
      return 'UP';
    }

    if (closest.floor < elevator.currentFloor) {
      return 'DOWN';
    }

    return closest.type === 'HALL' ? closest.direction : 'UP';
  }

  private selectInDirection(
    elevator: ElevatorSnapshot,
    sweepDirection: CallDirection,
  ): ElevatorRequest | null {
    const forward = this.selectClosestForwardCompatible(
      elevator,
      sweepDirection,
    );
    if (forward !== null) {
      return forward;
    }

    return this.selectFurthestOppositeHallCallAhead(elevator, sweepDirection);
  }

  private selectClosestForwardCompatible(
    elevator: ElevatorSnapshot,
    sweepDirection: CallDirection,
  ): ElevatorRequest | null {
    let best: ElevatorRequest | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const request of elevator.pendingRequests) {
      const isAtOrAhead =
        sweepDirection === 'UP'
          ? request.floor >= elevator.currentFloor
          : request.floor <= elevator.currentFloor;

      if (!isAtOrAhead) {
        continue;
      }

      const isCompatible =
        request.type === 'DESTINATION' || request.direction === sweepDirection;

      if (!isCompatible) {
        continue;
      }

      const distance = Math.abs(request.floor - elevator.currentFloor);
      if (distance < bestDistance) {
        best = request;
        bestDistance = distance;
      }
    }

    return best;
  }

  private selectFurthestOppositeHallCallAhead(
    elevator: ElevatorSnapshot,
    sweepDirection: CallDirection,
  ): ElevatorRequest | null {
    let best: ElevatorRequest | null = null;
    let bestDistance = -1;

    for (const request of elevator.pendingRequests) {
      if (request.type !== 'HALL' || request.direction === sweepDirection) {
        continue;
      }

      const isAhead =
        sweepDirection === 'UP'
          ? request.floor > elevator.currentFloor
          : request.floor < elevator.currentFloor;

      if (!isAhead) {
        continue;
      }

      const distance = Math.abs(request.floor - elevator.currentFloor);
      if (distance > bestDistance) {
        best = request;
        bestDistance = distance;
      }
    }

    return best;
  }

  private oppositeDirection(direction: CallDirection): CallDirection {
    return direction === 'UP' ? 'DOWN' : 'UP';
  }
}
