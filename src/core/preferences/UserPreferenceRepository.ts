import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IUserTablePreferenceRecord } from "./models";

interface IUserTablePreferenceSPItem {
  Id: number;
  PreferenceKey: string;
  UserEmail: string;
  ScreenKey: string;
  SettingsJson: string;
  SchemaVersion: number;
  Modified?: string;
}

function escapeODataString(value: string): string {
  return value.replace(/'/g, "''");
}

function mapItem(item: IUserTablePreferenceSPItem): IUserTablePreferenceRecord {
  return {
    id: item.Id,
    preferenceKey: item.PreferenceKey || "",
    userEmail: item.UserEmail || "",
    screenKey: item.ScreenKey || "",
    settingsJson: item.SettingsJson || "",
    schemaVersion: item.SchemaVersion || 1,
    modifiedAt: item.Modified,
  };
}

export default class UserPreferenceRepository extends ListRepository {
  public constructor(
    context: WebPartContext,
    private readonly listTitle?: string,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getByKey(
    preferenceKey: string,
    signal?: AbortSignal,
  ): Promise<IUserTablePreferenceRecord | null> {
    const escapedKey = escapeODataString(preferenceKey);
    const items = await this.getAllItems<IUserTablePreferenceSPItem>(
      this.getConfiguredListTitle(),
      {
        select: [
          "Id",
          "PreferenceKey",
          "UserEmail",
          "ScreenKey",
          "SettingsJson",
          "SchemaVersion",
          "Modified",
        ],
        filter: `PreferenceKey eq '${escapedKey}'`,
        top: 1,
      },
      signal,
    );

    return items.length > 0 ? mapItem(items[0]) : null;
  }

  public async upsert(
    record: IUserTablePreferenceRecord,
  ): Promise<IUserTablePreferenceRecord> {
    const preferenceUserId = await this.ensureUser(record.userEmail);
    const body: Record<string, unknown> = {
      PreferenceKey: record.preferenceKey,
      PreferenceUserId: preferenceUserId,
      UserEmail: record.userEmail,
      ScreenKey: record.screenKey,
      SettingsJson: record.settingsJson,
      SchemaVersion: record.schemaVersion,
    };

    if (record.id) {
      await this.updateItem(
        this.getConfiguredListTitle(),
        record.id,
        body,
      );
      return record;
    }

    try {
      const created = await this.addItem<IUserTablePreferenceSPItem>(
        this.getConfiguredListTitle(),
        body,
      );
      return { ...record, id: created.Id };
    } catch (error) {
      // A second tab/device may have created the unique key after our read.
      const existing = await this.getByKey(record.preferenceKey);
      if (!existing?.id) throw error;

      await this.updateItem(
        this.getConfiguredListTitle(),
        existing.id,
        body,
      );
      return { ...record, id: existing.id };
    }
  }

  private getConfiguredListTitle(): string {
    if (!this.listTitle) {
      throw new Error("User preference SharePoint List is unavailable.");
    }
    return this.listTitle;
  }
}

