export const DATA_SCOPE_CATALOG_PAGE_SIZE = 30;
export const DATA_SCOPE_CATALOG_RESOLVE_CHUNK_SIZE = 20;

export const DATA_SCOPE_CATALOG_FIELDS = {
  team: {
    code: 'TeamCode',
    name: 'TeamName',
    region: 'Region',
    isActive: 'IsActive',
  },
  project: {
    code: 'ProjectCode',
    name: 'ProjectName',
    customer: 'CustomerId',
    customerName: 'CustomerId/CustomerName',
    status: 'Status',
  },
  customer: {
    code: 'CustomerCode',
    name: 'CustomerName',
    region: 'Region',
    isActive: 'IsActive',
  },
} as const;
