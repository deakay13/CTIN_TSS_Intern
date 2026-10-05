import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_EMPLOYEES_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { getEmployeeDisplayName } from "@core/helper/employeeHelper";

interface ITssEmployeeContactItem {
  readonly Title?: string | null;
  readonly FullName?: string | null;
  readonly Phone?: string | null;
  readonly Email?: string | null;
}

export interface IIntakeEmailContactLookup {
  readonly email?: string;
  readonly fallbackName?: string;
}

export interface IIntakeEmailContact {
  readonly name?: string;
  readonly phone?: string;
  readonly found: boolean;
}

export interface IIntakeEmailContactResolver {
  resolve(
    input: IIntakeEmailContactLookup,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailContact>;
}

const trim = (value?: string | null): string | undefined => {
  const normalized = value?.trim();
  return normalized || undefined;
};

const normalizeEmail = (value?: string | null): string | undefined =>
  trim(value)?.toLowerCase();

const employeeEmail = (item: ITssEmployeeContactItem): string | undefined =>
  normalizeEmail(item.Email);

const escapeODataString = (value: string): string => value.replace(/'/g, "''");

/** Resolves acknowledgement contact details from the TSS employee directory. */
export class SharePointIntakeEmailContactResolver
  extends ListRepository
  implements IIntakeEmailContactResolver {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async resolve(
    input: IIntakeEmailContactLookup,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailContact> {
    const email = normalizeEmail(input.email);
    const fallbackName = trim(input.fallbackName);
    if (!email) return { name: fallbackName, found: false };

    const result = await this.getItems<ITssEmployeeContactItem>(
      ENV_TSS_EMPLOYEES_LIST_TITLE,
      {
        select: [
          "Title",
          "FullName",
          "Email",
          "Phone",
        ],
        filter: `Email eq '${escapeODataString(email)}'`,
        top: 2,
      },
      signal,
    );
    const employee = result.items.find((item) => employeeEmail(item) === email);

    if (!employee) return { name: fallbackName, found: false };

    return {
      name: getEmployeeDisplayName(employee),
      phone: trim(employee.Phone),
      found: true,
    };
  }
}
