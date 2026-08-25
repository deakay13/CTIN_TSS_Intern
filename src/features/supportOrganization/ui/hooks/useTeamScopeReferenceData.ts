import * as React from 'react';
import type { IDropdownOption } from '@fluentui/react';
import { ScopeType } from '../../domain/models/TeamScope';
import type { TeamScopeReferenceService } from '../../services/TeamScopeReferenceService';

export interface ITeamScopeReferenceDataResult {
  options: IDropdownOption[];
  isLoading: boolean;
  error: Error | undefined;
  reload: () => void;
}

export const useTeamScopeReferenceData = (
  scopeType: ScopeType,
  referenceService: TeamScopeReferenceService | undefined,
): ITeamScopeReferenceDataResult => {
  const [options, setOptions] = React.useState<IDropdownOption[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<Error | undefined>(undefined);
  const [reloadVersion, setReloadVersion] = React.useState(0);

  const reload = React.useCallback(() => setReloadVersion((version) => version + 1), []);

  React.useEffect(() => {
    let isMounted = true;
    if (scopeType === 'Default') {
      setOptions([]);
      setError(undefined);
      setIsLoading(false);
      return;
    }

    if (!referenceService) {
      setOptions([]);
      setError(new Error('Chưa cấu hình nguồn dữ liệu phạm vi nhận Ticket.'));
      setIsLoading(false);
      return;
    }

    const fetchData = async () => {
      setIsLoading(true);
      setError(undefined);
      try {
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
        }
      } catch (err) {
        if (isMounted) setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchData();
    return () => { isMounted = false; };
  }, [scopeType, referenceService, reloadVersion]);

  return { options, isLoading, error, reload };
};
