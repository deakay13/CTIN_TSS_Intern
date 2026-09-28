import * as React from "react";

import type { ISupportAccess } from "@features/supportAccess";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type { ISlaPolicy } from "../models/ISlaPolicy";
import type { IPublishSlaPolicyInput, ISlaPolicyCatalog } from "../models/ISlaPolicyCatalog";
import SlaPolicyService from "../services/SlaPolicyService";

export interface IUseSlaPolicyVMOptions {
  actor: ISupportAccess;
  catalog: ISlaPolicyCatalog;
  service: SlaPolicyService;
}

export const useSlaPolicyVM = ({ actor, catalog, service }: IUseSlaPolicyVMOptions) => {
  const [policies, setPolicies] = React.useState<readonly ISlaPolicy[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      setPolicies(await catalog.getAll());
      setError(undefined);
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể tải chính sách SLA.", "Chính sách SLA"));
    } finally {
      setIsLoading(false);
    }
  }, [catalog]);

  React.useEffect(() => { void reload(); }, [reload]);

  const publish = React.useCallback(async (input: IPublishSlaPolicyInput): Promise<void> => {
    await service.publishNextVersion(actor, input);
    await reload();
  }, [actor, reload, service]);

  const retire = React.useCallback(async (id: number): Promise<void> => {
    await service.retire(actor, id);
    await reload();
  }, [actor, reload, service]);

  return { policies, isLoading, error, reload, publish, retire };
};
