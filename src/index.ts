export type {
  CallDirection,
  DestinationRequest,
  Direction,
  ElevatorRequest,
  ElevatorSnapshot,
  FloorRange,
  HallCall,
} from './domain/types';

export {
  ElevatorDomainError,
  ElevatorNotFoundError,
  InvalidConfigurationError,
  InvalidFloorError,
  InvalidRequestError,
} from './domain/errors';

export { Elevator } from './domain/elevator';
export type { ElevatorOptions } from './domain/elevator';

export { ElevatorController } from './domain/elevator-controller';
export type { ElevatorControllerOptions } from './domain/elevator-controller';

export type { RouteStrategy } from './routing/route-strategy';
export { LookRouteStrategy } from './routing/look-route-strategy';
export { FifoRouteStrategy } from './routing/fifo-route-strategy';

export type { ElevatorSchedulingStrategy } from './scheduling/elevator-scheduling-strategy';
export { DirectionalProximityStrategy } from './scheduling/directional-proximity-strategy';
export { NearestElevatorStrategy } from './scheduling/nearest-elevator-strategy';
