import type {
  IIntakeEmailExclusionDraft,
  IIntakeEmailExclusionRule,
  IntakeEmailExclusionMatchType,
} from "../../domain/models/IntakeEmailExclusion";
import { toSupportDataAccessMessage } from "@features/supportCore";
import { IntakeEmailExclusionService } from "../../services/IntakeEmailExclusionService";

export type IntakeEmailExclusionTypeFilter =
  | "ALL"
  | IntakeEmailExclusionMatchType;
export type IntakeEmailExclusionStatusFilter = "ALL" | "Active" | "Inactive";

export class IntakeEmailExclusionViewModel {
  public rules: readonly IIntakeEmailExclusionRule[] = [];
  public isLoading = false;
  public isSaving = false;
  public changingStatusId?: number;
  public errorMessage?: string;
  public searchQuery = "";
  public typeFilter: IntakeEmailExclusionTypeFilter = "ALL";
  public statusFilter: IntakeEmailExclusionStatusFilter = "ALL";

  public constructor(private readonly service: IntakeEmailExclusionService) {}

  public async load(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = undefined;
    try {
      this.rules = await this.service.list();
    } catch (error) {
      this.errorMessage = this.messageOf(error);
    } finally {
      this.isLoading = false;
    }
  }

  public setSearchQuery(value: string): void {
    this.searchQuery = value;
  }

  public setTypeFilter(value: IntakeEmailExclusionTypeFilter): void {
    this.typeFilter = value;
  }

  public setStatusFilter(value: IntakeEmailExclusionStatusFilter): void {
    this.statusFilter = value;
  }

  public async save(
    draft: IIntakeEmailExclusionDraft,
    id?: number,
  ): Promise<boolean> {
    this.isSaving = true;
    this.errorMessage = undefined;
    try {
      if (id) await this.service.update(id, draft);
      else await this.service.create(draft);
      await this.reloadAfterMutation();
      return !this.errorMessage;
    } catch (error) {
      this.errorMessage = this.messageOf(error);
      return false;
    } finally {
      this.isSaving = false;
    }
  }

  public async setActive(id: number, isActive: boolean): Promise<boolean> {
    this.changingStatusId = id;
    this.errorMessage = undefined;
    try {
      await this.service.setActive(id, isActive);
      await this.reloadAfterMutation();
      return !this.errorMessage;
    } catch (error) {
      this.errorMessage = this.messageOf(error);
      return false;
    } finally {
      this.changingStatusId = undefined;
    }
  }

  public get filteredRules(): readonly IIntakeEmailExclusionRule[] {
    const search = this.searchQuery.trim().toLocaleLowerCase();
    return this.rules.filter((rule) => {
      if (this.typeFilter !== "ALL" && rule.matchType !== this.typeFilter) {
        return false;
      }
      if (
        this.statusFilter !== "ALL" &&
        (rule.isActive ? "Active" : "Inactive") !== this.statusFilter
      ) {
        return false;
      }
      return (
        !search ||
        rule.value.toLocaleLowerCase().includes(search) ||
        (rule.note || "").toLocaleLowerCase().includes(search)
      );
    });
  }

  private async reloadAfterMutation(): Promise<void> {
    try {
      this.rules = await this.service.list();
    } catch (error) {
      this.errorMessage = this.messageOf(error);
    }
  }

  private messageOf(error: unknown): string {
    return toSupportDataAccessMessage(error, "Không thể tải quy tắc loại trừ email.", "Quy tắc loại trừ email");
  }
}
