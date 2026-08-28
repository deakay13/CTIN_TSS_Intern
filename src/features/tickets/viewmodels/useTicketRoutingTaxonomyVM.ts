import * as React from "react";
import type { TicketRoutingAdapter } from "../adapters/TicketRoutingAdapter";
import type { ITicketRoutingTaxonomy } from "../contracts/ITicketDependencyGateways";
import { toTicketUserMessage } from "./ticketUserMessage";

export interface IUseTicketRoutingTaxonomyVMOptions {
  routingAdapter?: TicketRoutingAdapter;
}

/** Loads the read-only ADM taxonomy used by the Ticket assignment cascade. */
export const useTicketRoutingTaxonomyVM = ({
  routingAdapter,
}: IUseTicketRoutingTaxonomyVMOptions) => {
  const [taxonomy, setTaxonomy] = React.useState<ITicketRoutingTaxonomy>();
  const [isLoading, setIsLoading] = React.useState(Boolean(routingAdapter));
  const [error, setError] = React.useState<string>();
  const [reloadToken, setReloadToken] = React.useState(0);

  React.useEffect(() => {
    let disposed = false;
    setTaxonomy(undefined);
    setError(undefined);

    if (!routingAdapter || typeof routingAdapter.loadRoutingTaxonomy !== "function") {
      setIsLoading(false);
      return () => { disposed = true; };
    }

    setIsLoading(true);
    void routingAdapter.loadRoutingTaxonomy().then((loaded) => {
      if (!disposed) setTaxonomy(loaded);
    }).catch((reason: unknown) => {
      if (!disposed) setError(toTicketUserMessage(reason, "Không thể tải danh mục Lĩnh vực và Chuyên môn."));
    }).finally(() => {
      if (!disposed) setIsLoading(false);
    });

    return () => { disposed = true; };
  }, [reloadToken, routingAdapter]);

  return {
    taxonomy,
    isLoading,
    error,
    retry: () => setReloadToken((value) => value + 1),
  };
};
