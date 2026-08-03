export type FormAnswerValue =
  | string
  | number
  | boolean
  | readonly string[]
  | null;

export type FormAnswers = Readonly<Record<string, FormAnswerValue>>;

export interface IFormResponse {
  id: string;
  ticketId: number;
  templateCode: string;
  version: number;
  answers: FormAnswers;
  responseSummary: string;
  submittedAt: string;
}
