import type { ElevatorRequest, ElevatorSnapshot } from '../domain/types';

export interface RouteStrategy {
  selectNextRequest(elevator: ElevatorSnapshot): ElevatorRequest | null;
}
