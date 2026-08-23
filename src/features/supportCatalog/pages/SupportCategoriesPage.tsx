import * as React from "react";
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmContextQuery } from "../viewmodels/useMdmContextQuery";
import { useMdmDestinationAccessVM } from "../viewmodels/useMdmNavigationVM";
import { buildProjectsByCustomerPath } from "../navigation/mdmNavigation";

import { ReadOnlyCategories, type ICategoryNavigationProps } from "../components/CategoryManager/ReadOnlyCategories";
import { ManagedCategories } from "../components/CategoryManager/ManagedCategories";

export interface ISupportCategoriesPageProps {
  categories?: readonly ISupportCategory[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({
  categories,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { canViewProjects, canCreateProjects } = useMdmDestinationAccessVM();
  const navigationProps: ICategoryNavigationProps = {
    contextFilter: {
      customerCode: query.customerCode,
      invalid: query.invalidCustomerCode,
    },
    hasContext: Boolean(query.customerCode) || query.invalidCustomerCode,
    onClearContext: () => query.clear("customerCode"),
    getProjectsHref: canViewProjects
      ? (category) => buildProjectsByCustomerPath(category.code)
      : undefined,
    canCreateProjects,
  };

  if (catalog) {
    return (
      <ManagedCategories
        catalog={catalog}
        access={access}
        {...navigationProps}
      />
    );
  }
  return <ReadOnlyCategories categories={categories || []} {...navigationProps} />;
};

