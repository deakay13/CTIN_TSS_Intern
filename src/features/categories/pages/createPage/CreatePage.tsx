import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useCategoryContext } from "../../context/CategoryContext";
import { CategoryForm } from "../../components/CategoryForm/CategoryForm";
import { AccessDenied } from "@core/ui";

const CreatePage: React.FC = () => {
  const ctx = useCategoryContext();
  const navigate = useNavigate();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (ctx.roleResolved && !ctx.isManager) {
    return (
      <AccessDenied message="Chỉ Manager mới có quyền thêm danh mục." />
    );
  }

  const handleSubmit = async (values: {
    title: string;
    description: string;
    group: string;
    isStart: boolean;
    isFinish: boolean;
  }) => {
    setSaving(true);
    setError(null);
    try {
      await ctx.handleCreate(values);
      navigate("..");
    } catch (err: any) {
      setError(err?.message || "Tạo danh mục thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <CategoryForm
      pageTitle="Thêm danh mục mới"
      initialValues={{
        title: "",
        description: "",
        group: ctx.selectedGroup,
        isStart: false,
        isFinish: false,
      }}
      onSubmit={handleSubmit}
      onCancel={() => navigate("..")}
      saving={saving}
      error={error}
    />
  );
};

export default CreatePage;
