import type { ElevatorSnapshot, HallCall } from '../domain/types';

export interface ElevatorSchedulingStrategy {
  selectElevator(
    hallCall: HallCall,
    elevators: readonly ElevatorSnapshot[],
  ): string;
}
