export interface ITicketChannel {
  readonly id: number;
  readonly code: string;
  readonly label: string;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly isSystem: boolean;
  readonly etag?: string;
}

export interface ITicketChannelDraft {
  readonly code: string;
  readonly label: string;
  readonly isActive: boolean;
  readonly sortOrder: number;
  readonly isSystem: boolean;
}

export interface ITicketChannelSaveOptions {
  readonly expectedEtag?: string;
  readonly confirmReferencedDeactivation?: boolean;
}
