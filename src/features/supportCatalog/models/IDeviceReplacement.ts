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
}

export type IDeviceReplacementDraft = Omit<IDeviceReplacement, "id">;
