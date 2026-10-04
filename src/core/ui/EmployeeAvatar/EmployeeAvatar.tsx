import * as React from "react";
import { getInitials } from "@core/helper/dataHelper";

export interface IEmployeeAvatarProps {
  name: string;
  email?: string;
  size?: number;
}

const AVATAR_PALETTE = [
  { bg: "#e0f2fe", text: "#0369a1", border: "#bae6fd" },
  { bg: "#f3e8ff", text: "#7e22ce", border: "#e9d5ff" },
  { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
  { bg: "#fef3c7", text: "#b45309", border: "#fde68a" },
  { bg: "#ffe4e6", text: "#be123c", border: "#fecdd3" },
  { bg: "#e0e7ff", text: "#4338ca", border: "#c7d2fe" },
  { bg: "#ccfbf1", text: "#0f766e", border: "#99f6e4" },
  { bg: "#ffedd5", text: "#c2410c", border: "#fed7aa" },
] as const;

/** SharePoint employee photo, with the ticket queue's initials fallback. */
export const EmployeeAvatar: React.FC<IEmployeeAvatarProps> = ({ name, email, size = 24 }) => {
  const account = email?.trim();
  const photoUrl = account?.includes("@")
    ? `/_layouts/15/userphoto.aspx?size=M&accountname=${encodeURIComponent(account)}`
    : undefined;
  const [loadedPhotoUrl, setLoadedPhotoUrl] = React.useState<string>();
  const hasPhoto = !!photoUrl && loadedPhotoUrl === photoUrl;

  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = name.charCodeAt(index) + ((hash << 5) - hash);
  }
  const color = AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
  const circleStyle: React.CSSProperties = {
    boxSizing: "border-box",
    borderRadius: "50%",
    width: size,
    height: size,
    flexShrink: 0,
    userSelect: "none",
  };

  return (
    <span
      role="img"
      aria-label={name || account || "Nhân viên"}
      style={{ ...circleStyle, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
    >
      {!hasPhoto && (
        <span
          aria-hidden="true"
          style={{
            ...circleStyle,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: color.bg,
            color: color.text,
            border: `1px solid ${color.border}`,
            fontSize: size <= 24 ? 10 : 12,
            fontWeight: 700,
            letterSpacing: "0.3px",
            lineHeight: 1,
          }}
        >
          {getInitials(name) || "?"}
        </span>
      )}
      {photoUrl && (
        <img
          key={photoUrl}
          src={photoUrl}
          alt=""
          aria-hidden="true"
          style={{
            ...circleStyle,
            backgroundColor: "var(--color-neutral-100, #f1f5f9)",
            border: "1px solid var(--color-neutral-300, #cbd5e1)",
            objectFit: "cover",
            display: hasPhoto ? "block" : "none",
          }}
          onLoad={(event) => {
            const image = event.currentTarget;
            // SharePoint returns a transparent 1x1 image when no photo exists.
            setLoadedPhotoUrl(image.naturalWidth > 1 && image.naturalHeight > 1 ? photoUrl : undefined);
          }}
          onError={() => setLoadedPhotoUrl(undefined)}
        />
      )}
    </span>
  );
};

export default EmployeeAvatar;
