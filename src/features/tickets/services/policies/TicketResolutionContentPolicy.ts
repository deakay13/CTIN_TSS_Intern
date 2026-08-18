import type { ITicketReadModel, ITicketResolutionContent } from "../../contracts/ITicketContracts";

export const normalizeResolutionText = (value?: string): string | undefined => value?.trim() || undefined;

export const normalizeResolutionContent = (content: ITicketResolutionContent): ITicketResolutionContent => ({
  rootCause: normalizeResolutionText(content.rootCause),
  workaround: normalizeResolutionText(content.workaround),
  resolution: normalizeResolutionText(content.resolution),
});

export const mergeResolutionContent = (ticket: ITicketReadModel, content: ITicketResolutionContent): ITicketResolutionContent =>
  normalizeResolutionContent({
    rootCause: content.rootCause !== undefined ? content.rootCause : ticket.rootCause,
    workaround: content.workaround !== undefined ? content.workaround : ticket.workaround,
    resolution: content.resolution !== undefined ? content.resolution : ticket.resolution,
  });

export const hasCompleteClosureContent = (content: ITicketResolutionContent): boolean => {
  const normalized = normalizeResolutionContent(content);
  return Boolean(normalized.rootCause && normalized.workaround && normalized.resolution);
};

export const toPersistedResolutionChanges = (content: ITicketResolutionContent): Pick<ITicketReadModel, "rootCause" | "workaround" | "resolution"> => ({
  rootCause: content.rootCause || "",
  workaround: content.workaround || "",
  resolution: content.resolution || "",
});
