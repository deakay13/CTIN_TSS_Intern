import { SUPPORT_REGIONS } from '@features/supportCore';

import type {
  IDataScopeCatalogOption,
  IDataScopeCatalogPage,
  IDataScopeCatalogSearchProvider,
  IDataScopeResolveResult,
  KeyedDataScopeType,
} from './IDataScopeCatalogSearchProvider';

const REGION_LABELS: Record<string, string> = {
  North: 'Miền Bắc',
  Central: 'Miền Trung',
  South: 'Miền Nam',
};

const DEFAULT_CATALOG: Pick<Record<KeyedDataScopeType, IDataScopeCatalogOption[]>, 'Team' | 'Project' | 'Customer'> = {
  Team: [
    { key: 'TEAM_NORTH_L1', label: 'Đội L1 miền Bắc', description: 'Miền Bắc' },
    { key: 'TEAM_CENTRAL_L1', label: 'Đội L1 miền Trung', description: 'Miền Trung' },
    { key: 'TEAM_SOUTH_L1', label: 'Đội L1 miền Nam', description: 'Miền Nam' },
  ],
  Project: [
    { key: 'PRJ_TSS_01', label: 'Dự án TSS 01', description: 'Khách hàng: Công ty CTIN' },
    { key: 'PRJ_TSS_02', label: 'Dự án TSS 02', description: 'Khách hàng: VNPT' },
  ],
  Customer: [
    { key: 'CTIN', label: 'Công ty CTIN', description: 'Miền Bắc' },
    { key: 'VNPT', label: 'Tập đoàn VNPT', description: 'Toàn quốc' },
  ],
};

export class MockDataScopeCatalogSearchProvider implements IDataScopeCatalogSearchProvider {
  private readonly catalog: Record<KeyedDataScopeType, IDataScopeCatalogOption[]>;

  public constructor(
    seed: Partial<Record<KeyedDataScopeType, IDataScopeCatalogOption[]>> = {},
    private readonly pageSize: number = 30,
  ) {
    this.catalog = {
      Region: SUPPORT_REGIONS.map((key) => ({ key, label: REGION_LABELS[key] || key })),
      Team: seed.Team || DEFAULT_CATALOG.Team,
      Project: seed.Project || DEFAULT_CATALOG.Project,
      Customer: seed.Customer || DEFAULT_CATALOG.Customer,
    };
  }

  public async search(
    scopeType: KeyedDataScopeType,
    keyword: string,
    continuationToken?: string,
    _signal?: AbortSignal,
  ): Promise<IDataScopeCatalogPage> {
    const normalizedKeyword = this.normalize(keyword);
    const matched = this.catalog[scopeType].filter((option) =>
      !normalizedKeyword || [option.key, option.label, option.description || '']
        .some((value) => this.normalize(value).includes(normalizedKeyword)),
    );
    const start = this.parseOffset(continuationToken);
    const items = matched.slice(start, start + this.pageSize);
    const nextOffset = start + items.length;

    return {
      items,
      ...(nextOffset < matched.length ? { continuationToken: String(nextOffset) } : {}),
    };
  }

  public async resolveKeys(
    scopeType: KeyedDataScopeType,
    keys: readonly string[],
    _signal?: AbortSignal,
  ): Promise<IDataScopeResolveResult> {
    const optionsByKey = new Map(
      this.catalog[scopeType].map((option) => [this.normalize(option.key), option]),
    );
    const seen = new Set<string>();
    const items: IDataScopeCatalogOption[] = [];
    const unavailableKeys: string[] = [];

    keys.forEach((rawKey) => {
      const key = rawKey.trim();
      const normalizedKey = this.normalize(key);
      if (!normalizedKey || seen.has(normalizedKey)) return;

      seen.add(normalizedKey);
      const option = optionsByKey.get(normalizedKey);
      if (option) {
        items.push(option);
      } else {
        unavailableKeys.push(key);
      }
    });

    return { items, unavailableKeys };
  }

  private parseOffset(token?: string): number {
    const parsed = Number(token);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  }

  private normalize(value: string): string {
    return value.trim().toLocaleLowerCase();
  }
}
