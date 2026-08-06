import type { WebPartContext } from '@microsoft/sp-webpart-base';

import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from '@config/EnvConfig';
import ListRepository from '@core/repositories/ListRepository';
import { SUPPORT_REGIONS } from '@features/supportCore';

import {
  DATA_SCOPE_CATALOG_FIELDS,
  DATA_SCOPE_CATALOG_PAGE_SIZE,
  DATA_SCOPE_CATALOG_RESOLVE_CHUNK_SIZE,
} from '../config/dataScopeCatalogSharePointSchema';
import type {
  IDataScopeCatalogOption,
  IDataScopeCatalogPage,
  IDataScopeCatalogSearchProvider,
  IDataScopeResolveResult,
  KeyedDataScopeType,
} from '../services/IDataScopeCatalogSearchProvider';

type SharePointCatalogItem = Record<string, unknown>;

interface IScopeQueryConfiguration {
  code: string;
  name: string;
  activeFilter: string;
  select: string[];
  expand?: string[];
}

const REGION_LABELS: Record<string, string> = {
  North: 'Miền Bắc',
  Central: 'Miền Trung',
  South: 'Miền Nam',
};

export class SharePointDataScopeCatalogSearchProvider
  extends ListRepository
  implements IDataScopeCatalogSearchProvider {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async search(
    scopeType: KeyedDataScopeType,
    keyword: string,
    continuationToken?: string,
    signal?: AbortSignal,
  ): Promise<IDataScopeCatalogPage> {
    if (scopeType === 'Region') {
      return this.searchRegions(keyword);
    }

    const query = this.getSearchQuery(scopeType, keyword);
    console.log(
      `[SharePointDataScopeCatalogSearchProvider] Executing OData Query for list "${this.getListTitle(scopeType)}":`,
      JSON.stringify(query, null, 2)
    );

    const result = continuationToken
      ? await this.getItemsByUrl<SharePointCatalogItem>(continuationToken, signal)
      : await this.getItems<SharePointCatalogItem>(
        this.getListTitle(scopeType),
        query,
        signal,
      );

    console.log(
      `[SharePointDataScopeCatalogSearchProvider] Total raw items returned from SharePoint list "${this.getListTitle(scopeType)}": ${result.items.length} items.`
    );
    console.log(
      `[SharePointDataScopeCatalogSearchProvider] Raw SharePoint Items JSON (${this.getListTitle(scopeType)}):`,
      JSON.stringify(result.items, null, 2)
    );
    const mappedItems = result.items.map((item) => this.mapOption(scopeType, item));
    console.log(
      `[SharePointDataScopeCatalogSearchProvider] Mapped Catalog Options JSON (${scopeType}):`,
      JSON.stringify(mappedItems, null, 2)
    );

    return {
      items: mappedItems,
      ...(result.nextLink ? { continuationToken: result.nextLink } : {}),
    };
  }

  public async resolveKeys(
    scopeType: KeyedDataScopeType,
    keys: readonly string[],
    signal?: AbortSignal,
  ): Promise<IDataScopeResolveResult> {
    const requestedKeys = this.uniqueNormalizedKeys(keys);
    if (requestedKeys.length === 0) {
      return { items: [], unavailableKeys: [] };
    }

    if (scopeType === 'Region') {
      const regions = await this.searchRegions('');
      return this.resolveFromOptions(requestedKeys, regions.items);
    }

    const matched: IDataScopeCatalogOption[] = [];
    for (let index = 0; index < requestedKeys.length; index += DATA_SCOPE_CATALOG_RESOLVE_CHUNK_SIZE) {
      const chunk = requestedKeys.slice(index, index + DATA_SCOPE_CATALOG_RESOLVE_CHUNK_SIZE);
      const result = await this.getItems<SharePointCatalogItem>(
        this.getListTitle(scopeType),
        this.getResolveQuery(scopeType, chunk),
        signal,
      );
      matched.push(...result.items.map((item) => this.mapOption(scopeType, item)));
    }

    return this.resolveFromOptions(requestedKeys, matched);
  }

  private async searchRegions(keyword: string): Promise<IDataScopeCatalogPage> {
    const normalizedKeyword = this.normalize(keyword);
    return {
      items: SUPPORT_REGIONS
        .map((key) => ({ key, label: this.toRegionLabel(key) }))
        .filter((option) =>
          !normalizedKeyword || [option.key, option.label]
            .some((value) => this.normalize(value).includes(normalizedKeyword)),
        ),
    };
  }

  private getListTitle(scopeType: Exclude<KeyedDataScopeType, 'Region'>): string {
    switch (scopeType) {
      case 'Team':
        return ENV_TSS_SUPPORT_TEAMS_LIST_TITLE;
      case 'Project':
        return ENV_TSS_PROJECTS_LIST_TITLE;
      case 'Customer':
        return ENV_TSS_CUSTOMERS_LIST_TITLE;
    }
  }

  private getSearchQuery(scopeType: Exclude<KeyedDataScopeType, 'Region'>, keyword: string) {
    const { code, name, activeFilter, select, expand } = this.getScopeConfiguration(scopeType);
    const escapedKeyword = this.escapeODataLiteral(keyword.trim());
    const keywordFilter = escapedKeyword
      ? `(${`startswith(${code},'${escapedKeyword}')`} or ${`startswith(${name},'${escapedKeyword}')`})`
      : '';

    const filterComponents = [activeFilter, keywordFilter].filter(Boolean);
    const filter = filterComponents.length > 0 ? filterComponents.join(' and ') : undefined;

    return {
      select,
      ...(expand ? { expand } : {}),
      ...(filter ? { filter } : {}),
      top: DATA_SCOPE_CATALOG_PAGE_SIZE,
    };
  }

  private getResolveQuery(
    scopeType: Exclude<KeyedDataScopeType, 'Region'>,
    keys: readonly string[],
  ) {
    const { code, activeFilter, select, expand } = this.getScopeConfiguration(scopeType);
    const keyFilter = keys
      .map((key) => `${code} eq '${this.escapeODataLiteral(key)}'`)
      .join(' or ');

    const filterComponents = [activeFilter, keyFilter ? `(${keyFilter})` : ''].filter(Boolean);
    const filter = filterComponents.length > 0 ? filterComponents.join(' and ') : undefined;

    return {
      select,
      ...(expand ? { expand } : {}),
      ...(filter ? { filter } : {}),
      top: DATA_SCOPE_CATALOG_RESOLVE_CHUNK_SIZE,
    };
  }

  private getScopeConfiguration(
    scopeType: Exclude<KeyedDataScopeType, 'Region'>,
  ): IScopeQueryConfiguration {
    switch (scopeType) {
      case 'Team':
        return {
          code: DATA_SCOPE_CATALOG_FIELDS.team.code,
          name: DATA_SCOPE_CATALOG_FIELDS.team.name,
          activeFilter: `${DATA_SCOPE_CATALOG_FIELDS.team.isActive} eq true`,
          select: [
            DATA_SCOPE_CATALOG_FIELDS.team.code,
            DATA_SCOPE_CATALOG_FIELDS.team.name,
            DATA_SCOPE_CATALOG_FIELDS.team.region,
            DATA_SCOPE_CATALOG_FIELDS.team.isActive,
          ],
        };
      case 'Project':
        return {
          code: DATA_SCOPE_CATALOG_FIELDS.project.code,
          name: DATA_SCOPE_CATALOG_FIELDS.project.name,
          activeFilter: `${DATA_SCOPE_CATALOG_FIELDS.project.status} eq 'Active'`,
          select: [
            DATA_SCOPE_CATALOG_FIELDS.project.code,
            DATA_SCOPE_CATALOG_FIELDS.project.name,
            DATA_SCOPE_CATALOG_FIELDS.project.customerName,
            DATA_SCOPE_CATALOG_FIELDS.project.status,
          ],
          expand: [DATA_SCOPE_CATALOG_FIELDS.project.customer],
        };
      case 'Customer':
        return {
          code: DATA_SCOPE_CATALOG_FIELDS.customer.code,
          name: DATA_SCOPE_CATALOG_FIELDS.customer.name,
          activeFilter: `${DATA_SCOPE_CATALOG_FIELDS.customer.isActive} eq true`,
          select: [
            DATA_SCOPE_CATALOG_FIELDS.customer.code,
            DATA_SCOPE_CATALOG_FIELDS.customer.name,
            DATA_SCOPE_CATALOG_FIELDS.customer.region,
            DATA_SCOPE_CATALOG_FIELDS.customer.isActive,
          ],
        };
    }
  }

  private mapOption(scopeType: Exclude<KeyedDataScopeType, 'Region'>, item: SharePointCatalogItem): IDataScopeCatalogOption {
    switch (scopeType) {
      case 'Team':
        return {
          key: this.readString(item[DATA_SCOPE_CATALOG_FIELDS.team.code]),
          label: this.readString(item[DATA_SCOPE_CATALOG_FIELDS.team.name]),
          description: `Khu vực: ${this.toRegionLabel(this.readString(item[DATA_SCOPE_CATALOG_FIELDS.team.region]))}`,
        };
      case 'Project': {
        const customer = item[DATA_SCOPE_CATALOG_FIELDS.project.customer];
        const customerName = customer && typeof customer === 'object'
          ? this.readString((customer as Record<string, unknown>).CustomerName)
          : '';
        return {
          key: this.readString(item[DATA_SCOPE_CATALOG_FIELDS.project.code]),
          label: this.readString(item[DATA_SCOPE_CATALOG_FIELDS.project.name]),
          ...(customerName ? { description: `Khách hàng: ${customerName}` } : {}),
        };
      }
      case 'Customer':
        return {
          key: this.readString(item[DATA_SCOPE_CATALOG_FIELDS.customer.code]),
          label: this.readString(item[DATA_SCOPE_CATALOG_FIELDS.customer.name]),
          description: `Khu vực: ${this.toRegionLabel(this.readString(item[DATA_SCOPE_CATALOG_FIELDS.customer.region]))}`,
        };
    }
  }

  private resolveFromOptions(
    requestedKeys: readonly string[],
    options: readonly IDataScopeCatalogOption[],
  ): IDataScopeResolveResult {
    const optionsByKey = new Map(options.map((option) => [this.normalize(option.key), option]));
    const items: IDataScopeCatalogOption[] = [];
    const unavailableKeys: string[] = [];

    requestedKeys.forEach((key) => {
      const option = optionsByKey.get(this.normalize(key));
      if (option) {
        items.push(option);
      } else {
        unavailableKeys.push(key);
      }
    });

    return { items, unavailableKeys };
  }

  private uniqueNormalizedKeys(keys: readonly string[]): string[] {
    const seen = new Set<string>();
    const normalized: string[] = [];
    keys.forEach((rawKey) => {
      const key = rawKey.trim();
      const normalizedKey = this.normalize(key);
      if (!normalizedKey || seen.has(normalizedKey)) return;
      seen.add(normalizedKey);
      normalized.push(key);
    });
    return normalized;
  }

  private escapeODataLiteral(value: string): string {
    return value.replace(/'/g, "''");
  }

  private normalize(value: string): string {
    return value.trim().toLocaleLowerCase();
  }

  private readString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
  }

  private toRegionLabel(region: string): string {
    return REGION_LABELS[region] || region;
  }
}
