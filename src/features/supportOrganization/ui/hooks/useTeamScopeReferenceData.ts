import * as React from 'react';
import type { IDropdownOption } from '@fluentui/react';
import { ScopeType } from '../../domain/models/TeamScope';
import type { ITeamScopeTaxonomySnapshot } from '../../domain/models/TeamScopeReference';
import { TeamScopeTaxonomyPolicy } from '../../domain/policies/TeamScopeTaxonomyPolicy';
import type { TeamScopeReferenceService } from '../../services/TeamScopeReferenceService';
import { toSupportDataAccessMessage } from '@features/supportCore';

export interface ITeamScopeReferenceDataResult {
  options: IDropdownOption[];
  /** Populated only for the unified Domain/Specialization/Technology mode. */
  taxonomy?: ITeamScopeTaxonomySnapshot;
  isLoading: boolean;
  error: Error | undefined;
  reload: () => void;
}

export const useTeamScopeReferenceData = (
  scopeType: ScopeType,
  referenceService: TeamScopeReferenceService | undefined,
): ITeamScopeReferenceDataResult => {
  const [options, setOptions] = React.useState<IDropdownOption[]>([]);
  const [taxonomy, setTaxonomy] = React.useState<ITeamScopeTaxonomySnapshot | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<Error | undefined>(undefined);
  const [reloadVersion, setReloadVersion] = React.useState(0);

  const reload = React.useCallback(() => setReloadVersion((version) => version + 1), []);

  React.useEffect(() => {
    let isMounted = true;
    if (scopeType === 'Default') {
      setOptions([]);
      setTaxonomy(undefined);
      setError(undefined);
      setIsLoading(false);
      return;
    }

    if (!referenceService) {
      setOptions([]);
      setTaxonomy(undefined);
      setError(new Error('Chưa cấu hình nguồn dữ liệu phạm vi nhận Ticket.'));
      setIsLoading(false);
      return;
    }

    // The unified technical mode (and legacy Domain edit entries) load the
    // full taxonomy once instead of three independent flat option lists.
    const isTechnicalMode = TeamScopeTaxonomyPolicy.isTechnical(scopeType) || scopeType === 'Domain';

    // Never keep a previous scope/service/reload request's snapshot visible
    // as "ready" while a new one is in flight.
    setOptions([]);
    setTaxonomy(undefined);

    const fetchData = async () => {
      setIsLoading(true);
      setError(undefined);
      try {
        if (isTechnicalMode) {
          const snapshot = await referenceService.loadTaxonomy();
          if (isMounted) {
            setTaxonomy(snapshot);
            setOptions([]);
          }
        } else {
          const items = await referenceService.loadOptions(scopeType);
          if (isMounted) {
            setOptions(items.map(item => ({
              key: item.key,
              text: item.text,
              data: {
                code: item.key,
                name: item.text,
              }
            })));
            setTaxonomy(undefined);
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(new Error(toSupportDataAccessMessage(
            err,
            'Không thể tải dữ liệu tham chiếu phạm vi.',
            isTechnicalMode ? 'Danh mục chuyên môn' : 'Nhóm và năng lực',
          )));
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchData();
    return () => { isMounted = false; };
  }, [scopeType, referenceService, reloadVersion]);

  return { options, taxonomy, isLoading, error, reload };
};
