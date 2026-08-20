export type TicketWorkflowOperationStatus =
  | "Pending"
  | "Running"
  | "Completed"
  | "RetryPending"
  | "Failed"
  | "DeadLetter";

export type TicketWorkflowOperationType =
  | "StatusWaiting"
  | "StatusResume"
  | "FirstResponse"
  | "Resolve"
  | "Close";

/** Durable saga envelope. Persistence is provided by the TKT adapter. */
export interface ITicketWorkflowOperation {
  readonly id?: number;
  readonly operationKey: string;
  readonly correlationId: string;
  readonly ticketId: number;
  readonly operationType: TicketWorkflowOperationType;
  readonly payloadJson: string;
  readonly status: TicketWorkflowOperationStatus;
  readonly attemptCount: number;
  readonly nextRetryAt?: Date;
  readonly lastError?: string;
  readonly startedAt?: Date;
  readonly completedAt?: Date;
}

export interface ITicketWorkflowOperationStore {
  getByKey(operationKey: string): Promise<ITicketWorkflowOperation | undefined>;
  create(operation: ITicketWorkflowOperation): Promise<ITicketWorkflowOperation>;
  update(operation: Pick<ITicketWorkflowOperation, "operationKey" | "status"> & Partial<ITicketWorkflowOperation>): Promise<ITicketWorkflowOperation>;
  listRetryable(now: Date, limit: number): Promise<readonly ITicketWorkflowOperation[]>;
}
