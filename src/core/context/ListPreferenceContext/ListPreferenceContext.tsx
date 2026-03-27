import * as React from 'react';
import { createContext, useContext, useMemo } from 'react';

export interface IListPreferenceContext {
  defaultPageSize: number;
  pageSizeOptions: number[];
}

const DEFAULT_VALUE: IListPreferenceContext = {
  defaultPageSize: 10,
  pageSizeOptions: [10, 20, 50]
};

const ListPreferenceContext = createContext<IListPreferenceContext>(DEFAULT_VALUE);

export interface IListPreferenceProviderProps {
  value?: Partial<IListPreferenceContext>;
  children: React.ReactNode;
}

export const ListPreferenceProvider: React.FC<IListPreferenceProviderProps> = ({ value, children }) => {
  const merged = useMemo<IListPreferenceContext>(() => ({
    defaultPageSize: value?.defaultPageSize ?? DEFAULT_VALUE.defaultPageSize,
    pageSizeOptions: value?.pageSizeOptions && value.pageSizeOptions.length > 0
      ? value.pageSizeOptions
      : DEFAULT_VALUE.pageSizeOptions
  }), [value?.defaultPageSize, value?.pageSizeOptions]);

  return (
    <ListPreferenceContext.Provider value={merged}>
      {children}
    </ListPreferenceContext.Provider>
  );
};

export const useListPreference = (): IListPreferenceContext => {
  const context = useContext(ListPreferenceContext);
  if (!context) {
    throw new Error('useListPreference phải được sử dụng trong ListPreferenceProvider.');
  }
  return context;
};

export default ListPreferenceContext;
