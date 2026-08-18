export interface IDeviceReplacement {
  id: number;
  oldDeviceId: number;
  assetCode?: string;
  oldSerialNumber?: string;
  newSerial: string;
  replacementAt: string | Date;
  rmaCaseNo?: string;
  ticketId?: string;
  note?: string;
  owner?: string;
  rmaCreatedAt?: string | Date;
  receivedAt?: string | Date;
  defectReceivedAt?: string | Date;
  defectReturnedAt?: string | Date;
}

export type IDeviceReplacementDraft = Omit<IDeviceReplacement, "id">;
