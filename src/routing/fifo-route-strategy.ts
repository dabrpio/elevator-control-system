import type { ElevatorRequest, ElevatorSnapshot } from '../domain/types';
import type { RouteStrategy } from './route-strategy';

export class FifoRouteStrategy implements RouteStrategy {
  selectNextRequest(elevator: ElevatorSnapshot): ElevatorRequest | null {
    return elevator.pendingRequests[0] ?? null;
  }
}
