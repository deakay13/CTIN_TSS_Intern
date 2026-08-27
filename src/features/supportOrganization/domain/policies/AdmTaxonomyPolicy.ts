import type {
  AdmTaxonomyKind,
  IAdmSpecialization,
  IAdmTaxonomyItem,
  IAdmTechnology,
} from "../models/AdmTaxonomy";

const normalize = (value: string): string => value.trim().toLocaleLowerCase();

export const assertUniqueCode = (
  code: string,
  records: readonly IAdmTaxonomyItem[],
  label: string,
  currentId?: number,
): void => {
  const normalized = normalize(code);
  if (!normalized) throw new Error(`Vui lòng nhập Mã ${label}.`);

  const duplicated = records.some((record) =>
    record.id !== currentId && normalize(record.code) === normalized,
  );
  if (duplicated) throw new Error(`Mã ${label} đã tồn tại.`);
};

export const assertActiveParent = <T extends IAdmTaxonomyItem>(
  parentId: number,
  parents: readonly T[],
  label: string,
): T => {
  const parent = parents.find((item) => item.id === Number(parentId));
  if (!parent) throw new Error(`${label} được chọn không tồn tại.`);
  if (!parent.isActive) throw new Error(`${label} được chọn không còn hoạt động.`);
  return parent;
};

export const assertCanDeactivate = (
  kind: AdmTaxonomyKind,
  itemId: number,
  specializations: readonly IAdmSpecialization[],
  technologies: readonly IAdmTechnology[],
): void => {
  if (kind === "domain") {
    if (specializations.some((item) => item.domainId === itemId && item.isActive)) {
      throw new Error("Không thể ngừng Lĩnh vực vì vẫn còn Chuyên môn đang hoạt động.");
    }
    return;
  }

  if (kind === "specialization" && technologies.some(
    (item) => item.specializationId === itemId && item.isActive,
  )) {
    throw new Error("Không thể ngừng Chuyên môn vì vẫn còn Công nghệ đang hoạt động.");
  }
};
