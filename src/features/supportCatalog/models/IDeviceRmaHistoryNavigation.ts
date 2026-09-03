export interface IDeviceRmaHistoryNavigation {
  readonly canView: boolean;
  open(deviceId: number): void;
}

