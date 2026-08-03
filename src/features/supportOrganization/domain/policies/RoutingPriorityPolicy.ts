import { ROUTING_PRIORITY_MAX, ROUTING_PRIORITY_MIN } from '../../constants';

export const ROUTING_PRIORITY_ERROR = 'Độ ưu tiên phải là số nguyên từ 1 đến 999.';

export class RoutingPriorityPolicy {
  public static getError(priority: number): string | undefined {
    return Number.isInteger(priority) &&
      priority >= ROUTING_PRIORITY_MIN &&
      priority <= ROUTING_PRIORITY_MAX
      ? undefined
      : ROUTING_PRIORITY_ERROR;
  }

  public static assertValid(priority: number): void {
    const error = this.getError(priority);
    if (error) throw new Error(error);
  }
}
