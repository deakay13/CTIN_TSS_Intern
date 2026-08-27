import {
  ROUTING_PRIORITY_SUGGESTIONS,
} from '../../../../../src/features/supportOrganization/constants';
import { RoutingPriorityPolicy } from '../../../../../src/features/supportOrganization/domain/policies/RoutingPriorityPolicy';

describe('RoutingPriorityPolicy', () => {
  it('publishes the approved suggested priorities', () => {
    expect(ROUTING_PRIORITY_SUGGESTIONS).toEqual({
      Project: 10,
      Customer: 20,
      Technology: 30,
      Specialization: 40,
      Region: 50,
      SLA: 60,
      Severity: 60,
      Default: 999,
    });
  });

  it.each([1, 10, 999])('accepts integer priority %s', (priority) => {
    expect(RoutingPriorityPolicy.getError(priority)).toBeUndefined();
  });

  it.each([0, -1, 1.5, 1000, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid priority %s',
    (priority) => {
      expect(RoutingPriorityPolicy.getError(priority)).toBe(
        'Độ ưu tiên phải là số nguyên từ 1 đến 999.'
      );
    }
  );
});
