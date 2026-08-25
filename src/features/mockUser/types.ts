export interface IMockUserOption {
  email: string;
  displayName: string;
  description: string;
  role: string;
}

export type MockModeState = "none" | "checking" | "allowed" | "forbidden";
