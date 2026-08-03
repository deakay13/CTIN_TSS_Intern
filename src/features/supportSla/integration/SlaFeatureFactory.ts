import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IBusinessCalendarRepository } from "../models/IBusinessCalendar";
import type {
  ITicketSlaEventRepository,
  ITicketSlaRepository,
} from "../models/ITicketSlaLifecycle";
import BusinessCalendarRepository from "../repositories/BusinessCalendarRepository";
import InMemoryBusinessCalendarRepository from "../repositories/InMemoryBusinessCalendarRepository";
import {
  InMemoryTicketSlaEventRepository,
  InMemoryTicketSlaRepository,
} from "../repositories/InMemoryTicketSlaRepositories";
import TicketSlaEventRepository from "../repositories/TicketSlaEventRepository";
import TicketSlaRepository from "../repositories/TicketSlaRepository";

export type SlaFeatureDataSource = "Standalone" | "SharePoint";

export interface ISlaFeaturePersistence {
  ticketSlas: ITicketSlaRepository;
  ticketSlaEvents: ITicketSlaEventRepository;
  businessCalendars: IBusinessCalendarRepository;
}

export interface ISlaFeatureFactoryOptions {
  dataSource: SlaFeatureDataSource;
  context?: WebPartContext;
}

/**
 * Composition-root factory. Pages/ViewModels/Services consume only repository
 * ports and do not branch on the selected storage source.
 */
export const createSlaFeaturePersistence = (
  options: ISlaFeatureFactoryOptions,
): ISlaFeaturePersistence => {
  if (options.dataSource === "Standalone") {
    return {
      ticketSlas: new InMemoryTicketSlaRepository(),
      ticketSlaEvents: new InMemoryTicketSlaEventRepository(),
      businessCalendars: new InMemoryBusinessCalendarRepository(),
    };
  }
  if (!options.context) {
    throw new Error("SharePoint SLA data source requires a WebPartContext.");
  }
  return {
    ticketSlas: new TicketSlaRepository(options.context),
    ticketSlaEvents: new TicketSlaEventRepository(options.context),
    businessCalendars: new BusinessCalendarRepository(options.context),
  };
};
