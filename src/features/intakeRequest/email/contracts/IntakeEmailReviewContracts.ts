import type { IIntakeRequest } from "../../models/IIntakeRequest";
import type { IntakeEmailReviewDisposition } from "./IntakeEmailContracts";

export type IntakeEmailNeedsReviewAction =
  | IntakeEmailReviewDisposition
  | "RetryMove";

export interface IIntakeEmailReviewCommandInput {
  readonly intakeId: number;
  readonly action: IntakeEmailNeedsReviewAction;
  readonly targetTicketId?: number;
  readonly reason?: string;
}

export interface IIntakeEmailReviewCommandResult {
  readonly success: boolean;
  readonly message?: string;
  readonly updatedItem?: Partial<IIntakeRequest>;
}

export interface IIntakeEmailReviewRuntime {
  readonly isAvailable: boolean;
  readonly unavailableReason?: string;
  readonly allowedActions?: readonly IntakeEmailNeedsReviewAction[];
  executeReview(input: IIntakeEmailReviewCommandInput): Promise<IIntakeEmailReviewCommandResult>;
}
