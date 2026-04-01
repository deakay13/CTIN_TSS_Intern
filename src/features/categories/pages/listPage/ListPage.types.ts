import type { ICategoryGroup } from "../../config/constants";
import type { ICategory } from "../../models/ICategory";

export interface IListPageViewProps {
  groups: ICategoryGroup[];
  selectedGroup: string;
  selectedGroupMeta?: ICategoryGroup;
  onGroupSelect: (groupKey: string) => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
  canManage: boolean;
  onCreate: () => void;
  onEdit: (id: number) => void;
  onDelete: (id: number) => Promise<void>;
  items: ICategory[];
  allItemsCount: number;
  loading: boolean;
  emptyDescription: string;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}
