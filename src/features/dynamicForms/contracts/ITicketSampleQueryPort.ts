import type { FormTemplateAction } from "../models/formTemplate";

export interface IFrmTicketSample {
  readonly id: number;
  readonly ticketCode: string;
  readonly subject: string;
  readonly description?: string;
  readonly customerKey?: string;
  readonly customerLabel?: string;
  readonly projectKey?: string;
  readonly projectLabel?: string;
  readonly ticketTypeKey?: string;
  readonly severityCode?: string;
  readonly severityLabel?: string;
  readonly statusKey: string;
  readonly requesterName?: string;
  readonly requesterEmail?: string;
  readonly assigneeName?: string;
  readonly assigneeEmail?: string;
  readonly assigneePhone?: string;
  readonly rootCause?: string;
  readonly workaround?: string;
  readonly resolution?: string;
}

export interface ITicketSampleQueryInput {
  readonly search?: string;
  readonly action?: FormTemplateAction;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface ITicketSampleQueryPort {
  listSamples(input?: ITicketSampleQueryInput): Promise<readonly IFrmTicketSample[]>;
  getSample(ticketId: number): Promise<IFrmTicketSample | undefined>;
}
