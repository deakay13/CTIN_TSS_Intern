import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useCategoryContext } from "../../context/CategoryContext";
import { CategoryFormDesktop } from "./desktop/CategoryFormDesktop";
import { CategoryFormMobile } from "./mobile/CategoryFormMobile";
import type { ICategoryFormState } from "./CategoryForm.types";

interface ICategoryFormProps {
  initialValues: ICategoryFormState;
  onSubmit: (values: ICategoryFormState) => Promise<void>;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
  pageTitle: string;
}

export const CategoryForm: React.FC<ICategoryFormProps> = ({
  initialValues,
  onSubmit,
  onCancel,
  saving,
  error,
  pageTitle,
}) => {
  const ctx = useCategoryContext();
  const navigate = useNavigate();

  const [form, setForm] = React.useState<ICategoryFormState>(initialValues);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [formErrors, setFormErrors] = React.useState<Record<string, string>>({});
  const [isMobile, setIsMobile] = React.useState(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );

  React.useEffect(() => {
    setForm(initialValues);
    setFormError(null);
    setFormErrors({});
  }, [initialValues]);

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const update = React.useCallback((changes: Partial<ICategoryFormState>) => {
    setFormError(null);
    if (changes.group !== undefined) setFormErrors((e) => ({ ...e, group: "" }));
    if (changes.title !== undefined) setFormErrors((e) => ({ ...e, title: "" }));
    if (changes.description !== undefined) setFormErrors((e) => ({ ...e, description: "" }));
    setForm((prev) => ({ ...prev, ...changes }));
  }, []);

  const handleSubmit = async () => {
    const newErrors: Record<string, string> = {};
    if (!form.group) newErrors.group = "Vui lòng chọn nhóm.";
    if (!form.title.trim()) newErrors.title = "Tiêu đề là bắt buộc.";
    if (!form.description.trim()) newErrors.description = "Miêu tả là bắt buộc.";

    if (Object.keys(newErrors).length > 0) {
      setFormErrors(newErrors);
      return;
    }

    await onSubmit(form);
  };

  const isEditing = React.useMemo(
    () => Boolean(initialValues.title || initialValues.description),
    [initialValues.description, initialValues.title],
  );

  const existingItems = React.useMemo(
    () =>
      ctx.categories.filter((item) => {
        if (item.group !== form.group) {
          return false;
        }

        if (!isEditing) {
          return true;
        }

        return !(
          item.group === initialValues.group &&
          item.title === initialValues.title &&
          item.description === initialValues.description
        );
      }),
    [
      ctx.categories,
      form.group,
      initialValues.description,
      initialValues.group,
      initialValues.title,
      isEditing,
    ],
  );

  const viewProps = {
    pageTitle,
    form,
    saving,
    error: formError || error,
    errors: formErrors,
    onUpdate: update,
    onCancel,
    onSubmit: handleSubmit,
    isEditing,
    existingItems,
    onEditExisting: (id: number) => navigate(`/categories/edit/${id}`),
    onDeleteExisting: async (id: number) => {
      await ctx.handleDelete(id);
    },
  };

  return isMobile ? (
    <CategoryFormMobile {...viewProps} />
  ) : (
    <CategoryFormDesktop {...viewProps} />
  );
};

export default CategoryForm;
