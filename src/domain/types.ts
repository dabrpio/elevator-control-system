export type CallDirection = 'UP' | 'DOWN';
export type Direction = CallDirection | 'IDLE';

export interface FloorRange {
  readonly minFloor: number;
  readonly maxFloor: number;
}

export interface HallCall {
  readonly type: 'HALL';
  readonly floor: number;
  readonly direction: CallDirection;
}

export interface DestinationRequest {
  readonly type: 'DESTINATION';
  readonly floor: number;
}

export type ElevatorRequest = HallCall | DestinationRequest;

export interface ElevatorSnapshot {
  readonly id: string;
  readonly currentFloor: number;
  readonly direction: Direction;
  readonly pendingRequests: readonly ElevatorRequest[];
}
