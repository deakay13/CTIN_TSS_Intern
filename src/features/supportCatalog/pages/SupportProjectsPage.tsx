import * as React from "react";
import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmContextQuery } from "../viewmodels/useMdmContextQuery";
import { useMdmDestinationAccessVM } from "../viewmodels/useMdmNavigationVM";
import { useMdmGuidedCreationIntent } from "../viewmodels/useMdmGuidedCreationIntent";
import { ReadOnlyProjects } from "../components/ProjectManager/ReadOnlyProjects";
import { ManagedProjects } from "../components/ProjectManager/ManagedProjects";
import type { IProjectNavigationProps } from "../components/ProjectManager/types";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({
  projects,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { pendingIntent, clearPendingIntent } = useMdmGuidedCreationIntent();
  const {
    canViewDevices,
    canViewCustomers,
    canCreateProjects,
  } = useMdmDestinationAccessVM();
  React.useEffect(() => {
    if (!catalog && pendingIntent) clearPendingIntent();
  }, [catalog, clearPendingIntent, pendingIntent]);
  const navigationProps: IProjectNavigationProps = {
    contextFilter: {
      customerCode: query.customerCode,
      projectId: query.projectId,
      deviceId: query.deviceId,
      invalid: query.invalidCustomerCode || query.invalidProjectId || query.invalidDeviceId,
    },
    hasContext:
      Boolean(query.customerCode) ||
      Boolean(query.projectId) ||
      Boolean(query.deviceId) ||
      query.invalidCustomerCode ||
      query.invalidProjectId ||
      query.invalidDeviceId,
    onClearContext: () => query.clear("customerCode", "projectId", "deviceId"),
    canViewAssets: canViewDevices,
    canViewCustomers,
    canCreateProjects,
    guidedIntent: pendingIntent,
    clearGuidedIntent: clearPendingIntent,
  };

  if (catalog) {
    return (
      <ManagedProjects catalog={catalog} access={access} {...navigationProps} />
    );
  }
  return <ReadOnlyProjects projects={projects || []} {...navigationProps} />;
};
