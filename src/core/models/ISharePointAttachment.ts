export interface ISharePointAttachment {
  fileName: string;
  serverRelativeUrl: string;
  absoluteUrl: string;
  length?: number;
  uniqueId?: string;
}
