import * as React from 'react';
import type { IDropdownOption } from '@fluentui/react';
import { ScopeType } from '../../domain/models/TeamScope';
import CatalogLookupRepository from '../../../supportCatalog/repositories/CatalogLookupRepository';

export interface ITeamScopeReferenceDataResult {
  options: IDropdownOption[];
  isLoading: boolean;
  error: Error | undefined;
}

export const useTeamScopeReferenceData = (
  scopeType: ScopeType,
  catalogLookupRepo: CatalogLookupRepository | undefined
): ITeamScopeReferenceDataResult => {
  const [options, setOptions] = React.useState<IDropdownOption[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<Error | undefined>(undefined);

  React.useEffect(() => {
    let isMounted = true;
    if (scopeType === 'Default') {
      setOptions([]);
      return;
    }
    
    if (!catalogLookupRepo) return;

    const fetchData = async () => {
      setIsLoading(true);
      setError(undefined);
      try {
        let items: { value: string; label: string; code?: string; name?: string }[] = [];
        
        if (scopeType === 'Project') {
          items = await catalogLookupRepo.getProjectOptions();
        } else if (scopeType === 'Customer') {
          items = await catalogLookupRepo.getCustomerOptions();
        } else if (scopeType === 'Severity') {
          items = await catalogLookupRepo.getSeverityOptions();
        } else if (scopeType === 'SLA') {
          items = await catalogLookupRepo.getSlaOptions();
        } else if (scopeType === 'Technology') {
          items = await catalogLookupRepo.getTechnologyOptions();
        } else if (scopeType === 'Region') {
          items = await catalogLookupRepo.getRegionOptions();
        }

        if (isMounted) {
          setOptions(items.map(item => ({ 
            key: item.value, 
            text: item.label,
            data: { 
              code: item.code || item.value, 
              name: item.name || item.label 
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
  }, [scopeType, catalogLookupRepo]);

  return { options, isLoading, error };
};
