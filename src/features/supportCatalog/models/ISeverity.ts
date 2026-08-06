export interface ISeverity {
  id: number;
  /** SharePoint SeverityCode (for example SVRT-02). */
  code: string;
  level: string;
}

export interface ISeverityRepository {
  list(): Promise<readonly ISeverity[]>;
}

