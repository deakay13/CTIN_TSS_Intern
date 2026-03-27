import * as React from "react";
import { budgetToWords, formatCurrency } from "@core/helper";

/**
 * Display budget value as both formatted number and Vietnamese words.
 */
export const BudgetDisplay: React.FC<{ budget?: number | string }> = ({
  budget,
}) => {
  if (budget === undefined || budget === null) return <span>—</span>;

  const words = budgetToWords(budget);
  const formatted = formatCurrency(budget);
  if (formatted === "—") return <span>—</span>;

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span style={{ fontWeight: 600, color: "#0078d4" }}>
        {formatted} VNĐ
      </span>
      {words && (
        <span
          style={{
            fontSize: 11,
            color: "#666",
            fontStyle: "italic",
            marginTop: 2,
          }}
        >
          {words}
        </span>
      )}
    </div>
  );
};

/**
 * Resolve display name from email Map, gracefully falling back to raw name data.
 */
export const getUserDisplayName = (
  email: string | undefined,
  name: string | undefined,
  nameMap: Record<string, string>,
): string => {
  return (email && nameMap[email.toLowerCase()]) || name || "—";
};
