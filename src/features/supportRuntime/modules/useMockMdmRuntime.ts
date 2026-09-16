import * as React from "react";

import {
  createMockSupportCatalog,
  getMockSupportImportSchemas,
  getMockSupportImportSources,
  MockSupportImportDataSource,
} from "@features/supportMock";
import { useMockCatalogSnapshot } from "../useMockCatalogSnapshot";
import { InMemoryTicketChannelRepository } from "@features/supportCatalog";

/**
 * Owner: feature/mdm-master-data.
 * AI scope: compose MDM mock dependencies here; do not extend the root runtime.
 */
export const useMockMdmRuntime = () => {
  const supportCatalog = React.useMemo(createMockSupportCatalog, []);
  const ticketChannelRepository = React.useMemo(
    () => new InMemoryTicketChannelRepository(),
    [],
  );
  const catalogSnapshot = useMockCatalogSnapshot(supportCatalog);
  const supportImportDataSource = React.useMemo(
    () => new MockSupportImportDataSource(),
    [],
  );
  const importSchemas = React.useMemo(getMockSupportImportSchemas, []);
  const importSources = React.useMemo(getMockSupportImportSources, []);

  return {
    assets: catalogSnapshot.assets,
    importSchemas,
    importSources,
    supportCatalog,
    ticketChannelRepository,
    supportCategories: catalogSnapshot.categories,
    supportImportDataSource,
    supportProjects: catalogSnapshot.projects,
  };
};

export type MockMdmRuntime = ReturnType<typeof useMockMdmRuntime>;
