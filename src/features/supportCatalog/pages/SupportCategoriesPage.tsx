import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { ISupportCategory } from "../models/ISupportCategory";

export interface ISupportCategoriesPageProps {
  categories?: readonly ISupportCategory[];
}

export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({ categories = [] }) => (
  <PageLayout title="Danh mục hỗ trợ">
    {categories.length === 0 ? <PageState kind="empty" message="Chưa có danh mục hỗ trợ trong phạm vi của bạn." /> : (
      <ul>{categories.map((category) => <li key={category.id}>{category.code} · {category.name}</li>)}</ul>
    )}
  </PageLayout>
);
