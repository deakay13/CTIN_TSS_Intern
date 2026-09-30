export interface IIntakeEmailReplyContext {
  readonly intakeId?: number;
  readonly ticketId?: number;
  readonly referenceCode: string;
  readonly recipientEmail: string;
  readonly recipientName: string;
  readonly sourceToRecipients?: readonly string[];
  readonly sourceCcRecipients?: readonly string[];
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly ticketTypeKey?: string;
  readonly severityCode?: string;
  readonly statusKey?: string;
  readonly summary?: string;
  readonly issueDescription?: string;
  readonly assigneeName?: string;
  readonly assigneeEmail?: string;
  readonly rootCause?: string;
  readonly workaround?: string;
  readonly resolution?: string;
}

export interface IIntakeEmailTemplateChoice {
  readonly key: string;
  readonly name: string;
  readonly scopeLabel: string;
  readonly subject: string;
  readonly body: string;
}

export interface IIntakeEmailTemplateChoiceSet {
  readonly choices: readonly IIntakeEmailTemplateChoice[];
  readonly recommendedKey?: string;
  readonly warning?: string;
  readonly sourceToRecipients?: readonly string[];
  readonly sourceCcRecipients?: readonly string[];
  readonly systemCcRecipient?: string;
}

export interface IIntakeEmailTemplateGateway {
  prepare(
    context: IIntakeEmailReplyContext,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailTemplateChoiceSet>;
}

export interface IIntakeEmailSenderPayload {
  readonly recipientEmail: string;
  readonly recipientName: string;
  readonly ccRecipients: readonly string[];
  readonly subject: string;
  readonly body: string;
  readonly idempotencyKey: string;
}

export interface IIntakeEmailSender {
  send(payload: IIntakeEmailSenderPayload): Promise<boolean>;
}

export interface IIntakeEmailReplySendInput {
  readonly context: IIntakeEmailReplyContext;
  readonly selectedTemplateKey: string;
  readonly recipientEmail: string;
  readonly recipientName: string;
  readonly additionalCcRecipients?: readonly string[];
  readonly subject: string;
  readonly body: string;
}

export type IntakeEmailReplySendResult =
  | { readonly status: "sent" }
  | {
    readonly status: "sent_with_tracking_error";
    readonly warning: string;
  };

export interface IIntakeEmailReplyService {
  prepare(
    context: IIntakeEmailReplyContext,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailTemplateChoiceSet>;
  send(input: IIntakeEmailReplySendInput): Promise<IntakeEmailReplySendResult>;
}

export interface IIntakeEmailReplyRuntime {
  readonly status: "loading" | "ready" | "error";
  readonly error?: string;
  readonly service?: IIntakeEmailReplyService;
  retry(): void;
}
