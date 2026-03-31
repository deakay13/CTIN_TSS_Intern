// ── APC (Assign Project Code) interfaces ──────────────────────────────────────

export interface IApcProjectCandidate {
  projectId: string;
  title: string;
  bu: string;
  am: string;
  customer: string;
  year: number;
}

export type ApcCodeStatus =
  | "Approved"
  | "PendingBUApproval"
  | "PendingBODApproval"
  | "Rejected"
  | "Unknown";

export interface IApcCodeStatusResult {
  projectId: string;
  code?: string;
  status: ApcCodeStatus;
}
