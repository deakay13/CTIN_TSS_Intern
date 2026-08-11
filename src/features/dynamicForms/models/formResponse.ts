export type FormAnswerValue =
  | string
  | number
  | boolean
  | readonly string[]
  | null;

export type FormAnswers = Readonly<Record<string, FormAnswerValue>>;

export interface IFormResponseTemplateSnapshot {
  templateCode: string;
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
