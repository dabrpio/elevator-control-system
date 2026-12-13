export abstract class ElevatorDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidFloorError extends ElevatorDomainError {}

export class InvalidRequestError extends ElevatorDomainError {}

export class ElevatorNotFoundError extends ElevatorDomainError {}

export class InvalidConfigurationError extends ElevatorDomainError {}
