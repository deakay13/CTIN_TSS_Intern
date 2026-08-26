import * as React from "react";

export const normalizeSearchText = (str?: string): string => {
  if (!str) return "";
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").trim();
};

export const matchesSearch = (text?: string, term?: string): boolean => {
  if (!term || !term.trim()) return true;
  if (!text) return false;
  return normalizeSearchText(text).includes(normalizeSearchText(term));
};

export const parseDateFilter = (val?: string): Date | null => {
  if (!val || !val.trim()) return null;
  if (val.includes("/")) {
    const parts = val.split("/").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return new Date(parts[2], parts[1] - 1, parts[0]);
    }
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
};

export const toDateValue = (date: Date | string | undefined): string => {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

export const formatDateDisplay = (date: Date | string | undefined): string => {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export const parseExcelDate = (val: any): Date => {
  if (!val) return new Date();
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  const str = String(val).trim();
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;
  const dmYMatch = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dmYMatch) {
    const day = Number(dmYMatch[1]), month = Number(dmYMatch[2]), year = Number(dmYMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }
  return new Date();
};
