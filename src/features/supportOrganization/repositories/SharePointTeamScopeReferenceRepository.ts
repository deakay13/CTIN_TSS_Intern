import type { WebPartContext } from '@microsoft/sp-webpart-base';
import { ENV_TSS_TARGET_SITE_URL } from '@config/EnvConfig';
import ListRepository from '@core/repositories/ListRepository';
import CatalogLookupRepository from '../../supportCatalog/repositories/CatalogLookupRepository';
import type {
  ITeamScopeDomainOption,
  ITeamScopeReferenceOption,
  ITeamScopeSpecializationOption,
  ITeamScopeTaxonomySnapshot,
  ITeamScopeTechnologyOption,
  TeamScopeLegacyType,
  TeamScopeTaxonomyOption,
  TeamScopeTaxonomyType,
} from '../domain/models/TeamScopeReference';
import type { ITeamScopeReferenceRepository } from './ITeamScopeReferenceRepository';

const LISTS = {
  domains: 'TSS_Domains',
  specializations: 'TSS_Specializations',
  technologies: 'TSS_Technologies',
} as const;

const DOMAIN_SELECT = ['Id', 'Title', 'DomainCode', 'SortOrder', 'IsActive'];
const SPECIALIZATION_SELECT = ['Id', 'Title', 'SpecializationCode', 'DomainId/Id', 'SortOrder', 'IsActive'];
const TECHNOLOGY_SELECT = ['Id', 'Title', 'TechnologyCode', 'SpecializationId/Id', 'SortOrder', 'IsActive'];

type LegacyLookup = Pick<CatalogLookupRepository,
  'getProjectOptions' | 'getCustomerOptions' | 'getRegionOptions' | 'getSlaOptions' | 'getSeverityOptions'>;

export class SharePointTeamScopeReferenceRepository extends ListRepository implements ITeamScopeReferenceRepository {
  private readonly legacyLookup: LegacyLookup;

  public constructor(context: WebPartContext, legacyLookup?: LegacyLookup) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.legacyLookup = legacyLookup || new CatalogLookupRepository(context);
  }

  public async getLegacyOptions(scopeType: TeamScopeLegacyType): Promise<ReadonlyArray<ITeamScopeReferenceOption>> {
    let items: Array<{ value: string; label: string }>;
    switch (scopeType) {
      case 'Project': items = await this.legacyLookup.getProjectOptions(); break;
      case 'Customer': items = await this.legacyLookup.getCustomerOptions(); break;
      case 'Region': items = await this.legacyLookup.getRegionOptions(); break;
      case 'SLA': items = await this.legacyLookup.getSlaOptions(); break;
      case 'Severity': items = await this.legacyLookup.getSeverityOptions(); break;
    }
    return items!.map((item) => ({ key: String(item.value), text: String(item.label) }));
  }

  public async getActiveTaxonomy(): Promise<ITeamScopeTaxonomySnapshot> {
    const [domainItems, specializationItems, technologyItems] = await Promise.all([
      this.getAllItems<any>(LISTS.domains, { select: DOMAIN_SELECT, orderBy: [{ field: 'SortOrder' }, { field: 'Title' }] }),
      this.getAllItems<any>(LISTS.specializations, {
        select: SPECIALIZATION_SELECT,
        expand: ['DomainId'],
        orderBy: [{ field: 'SortOrder' }, { field: 'Title' }],
      }),
      this.getAllItems<any>(LISTS.technologies, {
        select: TECHNOLOGY_SELECT,
        expand: ['SpecializationId'],
        orderBy: [{ field: 'SortOrder' }, { field: 'Title' }],
      }),
    ]);

    const domains = domainItems
      .filter((item) => this.isActive(item.IsActive))
      .map((item) => this.mapDomain(item));
    const domainById = new Map(domains.map((item) => [item.id, item]));

    const activeSpecializationItems = specializationItems.filter((item) => this.isActive(item.IsActive));
    const specializations = activeSpecializationItems.map((item) => {
      const specialization = this.mapSpecialization(item, domainById);
      return specialization;
    });
    const specializationById = new Map(specializations.map((item) => [item.id, item]));

    const technologies = technologyItems
      .filter((item) => this.isActive(item.IsActive))
      .map((item) => this.mapTechnology(item, specializationById));

    return {
      domains: this.sortOptions(domains).map(({ sortOrder, ...option }) => option),
      specializations: this.sortOptions(specializations).map(({ sortOrder, ...option }) => option),
      technologies: this.sortOptions(technologies).map(({ sortOrder, ...option }) => option),
    };
  }

  public async resolveActiveTaxonomyValue(
    scopeType: TeamScopeTaxonomyType,
    code: string,
  ): Promise<TeamScopeTaxonomyOption | null> {
    const normalizedCode = this.normalizeCode(code);
    if (!normalizedCode) return null;
    const snapshot = await this.getActiveTaxonomy();
    if (scopeType === 'Domain') {
      return snapshot.domains.find((item) => item.key === normalizedCode) || null;
    }
    if (scopeType === 'Specialization') {
      return snapshot.specializations.find((item) => item.key === normalizedCode) || null;
    }
    return snapshot.technologies.find((item) => item.key === normalizedCode) || null;
  }

  private mapDomain(item: any): ITeamScopeDomainOption & { sortOrder: number } {
    return {
      id: this.requiredId(item, LISTS.domains),
      key: this.requiredCode(item.DomainCode, LISTS.domains),
      text: this.requiredText(item.Title, LISTS.domains),
      sortOrder: this.sortOrder(item.SortOrder),
    };
  }

  private mapSpecialization(
    item: any,
    domainById: Map<number, ITeamScopeDomainOption>,
  ): ITeamScopeSpecializationOption & { sortOrder: number } {
    const code = this.requiredCode(item.SpecializationCode, LISTS.specializations);
    const domainId = this.lookupId(item.DomainId, LISTS.specializations, code);
    const domain = domainById.get(domainId);
    if (!domain) throw new Error(`Dữ liệu ${LISTS.specializations} không hợp lệ: ${code} không có Lĩnh vực cha đang hoạt động.`);
    return {
      id: this.requiredId(item, LISTS.specializations),
      key: code,
      text: this.requiredText(item.Title, LISTS.specializations),
      domainId,
      domainCode: domain.key,
      sortOrder: this.sortOrder(item.SortOrder),
    };
  }

  private mapTechnology(
    item: any,
    specializationById: Map<number, ITeamScopeSpecializationOption>,
  ): ITeamScopeTechnologyOption & { sortOrder: number } {
    const code = this.requiredCode(item.TechnologyCode, LISTS.technologies);
    const specializationId = this.lookupId(item.SpecializationId, LISTS.technologies, code);
    const specialization = specializationById.get(specializationId);
    if (!specialization) throw new Error(`Dữ liệu ${LISTS.technologies} không hợp lệ: ${code} không có Chuyên môn cha đang hoạt động.`);
    return {
      id: this.requiredId(item, LISTS.technologies),
      key: code,
      text: this.requiredText(item.Title, LISTS.technologies),
      specializationId,
      specializationCode: specialization.key,
      domainCode: specialization.domainCode,
      sortOrder: this.sortOrder(item.SortOrder),
    };
  }

  private sortOptions<T extends ITeamScopeReferenceOption & { sortOrder: number }>(items: T[]): T[] {
    return [...items].sort((first, second) =>
      first.sortOrder - second.sortOrder || first.text.localeCompare(second.text, 'vi') || first.key.localeCompare(second.key)
    );
  }

  private requiredId(item: any, listTitle: string): number {
    const id = Number(item && (item.Id ?? item.ID));
    if (!Number.isFinite(id) || id <= 0) throw new Error(`Dữ liệu ${listTitle} không có ID hợp lệ.`);
    return id;
  }

  private lookupId(value: any, listTitle: string, code: string): number {
    const id = Number(value && (value.Id ?? value.ID));
    if (!Number.isFinite(id) || id <= 0) throw new Error(`Dữ liệu ${listTitle} không hợp lệ: ${code} thiếu lookup cha.`);
    return id;
  }

  private requiredText(value: unknown, listTitle: string): string {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) throw new Error(`Dữ liệu ${listTitle} thiếu tên hiển thị.`);
    return text;
  }

  private requiredCode(value: unknown, listTitle: string): string {
    const code = this.normalizeCode(value);
    if (!code) throw new Error(`Dữ liệu ${listTitle} thiếu mã chuẩn.`);
    return code;
  }

  private normalizeCode(value: unknown): string {
    return typeof value === 'string' ? value.trim().toUpperCase() : '';
  }

  private sortOrder(value: unknown): number {
    const order = Number(value);
    return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
  }

  private isActive(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
  }
}
