import type { ICategory } from "../../models/ICategory";

export interface ICategoryFormState {
  title: string;
  description: string;
  group: string;
  isStart: boolean;
  isFinish: boolean;
}

export interface ICategoryFormViewProps {
  pageTitle: string;
  form: ICategoryFormState;
  saving: boolean;
  error: string | null;
  errors?: Record<string, string>;
  onUpdate: (changes: Partial<ICategoryFormState>) => void;
  onCancel: () => void;
  onSubmit: () => void | Promise<void>;
  isEditing: boolean;
  existingItems: ICategory[];
  onEditExisting: (id: number) => void;
  onDeleteExisting: (id: number) => Promise<void>;
}
