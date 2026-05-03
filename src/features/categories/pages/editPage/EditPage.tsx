import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useCategoryContext } from "../../context/CategoryContext";
import { CategoryForm } from "../../components/CategoryForm/CategoryForm";
import { AccessDenied, Spinner } from "@core/ui";
import { safeAction } from "@core/helper";

const EditPage: React.FC = () => {
  const ctx = useCategoryContext();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [initialValues, setInitialValues] = React.useState<{
    title: string;
    description: string;
    group: string;
    isStart: boolean;
    isFinish: boolean;
  } | null>(null);

  const numericId = id ? parseInt(id, 10) : NaN;

  React.useEffect(() => {
    if (isNaN(numericId)) {
      setLoadError("ID không hợp lệ.");
      return;
    }

    // Tìm trong cache trước
    const cached = ctx.categories.find((c) => c.id === numericId);
    if (cached) {
      setInitialValues({
        title: cached.title,
        description: cached.description,
        group: cached.group,
        isStart: cached.isStart === true,
        isFinish: cached.isFinish === true,
      });
      return;
    }

    // Nếu chưa có, fetch từ server
    void safeAction(
      () => ctx.service.getById(numericId),
      "Tải danh mục",
    ).then((result) => {
      if (!result.success) {
        setLoadError(result.error);
      } else if (!result.data) {
        setLoadError("Không tìm thấy danh mục.");
      } else {
        setInitialValues({
          title: result.data.title,
          description: result.data.description,
          group: result.data.group,
          isStart: result.data.isStart === true,
          isFinish: result.data.isFinish === true,
        });
      }
    });
  }, [numericId, ctx.categories, ctx.service]);

  if (ctx.roleResolved && !ctx.isManager) {
    return <AccessDenied message="Chỉ Manager mới có quyền chỉnh sửa danh mục." />;
  }

  if (loadError) {
    return (
      <div style={{ padding: 24, color: "#dc2626" }}>{loadError}</div>
    );
  }

  if (!initialValues) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
        <Spinner size="large" label="Đang tải..." />
      </div>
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
      await ctx.handleUpdate(numericId, values);
      navigate("..");
    } catch (err: any) {
      setError(err?.message || "Cập nhật danh mục thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <CategoryForm
      pageTitle="Chỉnh sửa danh mục"
      initialValues={initialValues}
      onSubmit={handleSubmit}
      onCancel={() => navigate("..")}
      saving={saving}
      error={error}
    />
  );
};

export default EditPage;
