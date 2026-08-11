export type FormAnswerValue =
  | string
  | number
  | boolean
  | readonly string[]
  | null;

export type FormAnswers = Readonly<Record<string, FormAnswerValue>>;

export interface IFormResponseTemplateSnapshot {
  templateCode: string;
  /** Business release number pinned for TKT and reporting compatibility. */
  version: number;
  revisionLabel: string;
  action: import("./formTemplate").FormTemplateAction;
  fields: readonly import("./formField").IFormFieldDefinition[];
}

export interface IFormResponse {
  id: string;
  ticketId: number;
  templateCode: string;
  version: number;
  templateSnapshot: IFormResponseTemplateSnapshot;
  answers: FormAnswers;
  responseSummary: string;
  submittedAt: string;
}
