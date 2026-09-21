import * as React from "react";

import { getInitials } from "@core/helper/dataHelper";

import type { ISlaRecipientIdentity } from "../../models/ISlaNotification";

const IDENTITY_AVATAR_PALETTE = [
  { bg: "#e0f2fe", text: "#0369a1", border: "#bae6fd" },
  { bg: "#f3e8ff", text: "#7e22ce", border: "#e9d5ff" },
  { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
  { bg: "#fef3c7", text: "#b45309", border: "#fde68a" },
  { bg: "#ffe4e6", text: "#be123c", border: "#fecdd3" },
  { bg: "#e0e7ff", text: "#4338ca", border: "#c7d2fe" },
  { bg: "#ccfbf1", text: "#0f766e", border: "#99f6e4" },
  { bg: "#ffedd5", text: "#c2410c", border: "#fed7aa" },
] as const;

export const slaRecipientDisplayName = (identity: ISlaRecipientIdentity): string => {
  const displayName = identity.displayName?.trim();
  if (displayName && displayName.toLowerCase() !== identity.email.trim().toLowerCase()) {
    return displayName;
  }
  const localPart = identity.email.split("@")[0].replace(/[._-]+/g, " ").trim();
  return localPart || "Người nhận";
};

const getIdentityAvatarColor = (name: string): typeof IDENTITY_AVATAR_PALETTE[number] => {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = name.charCodeAt(index) + ((hash << 5) - hash);
  }
  return IDENTITY_AVATAR_PALETTE[Math.abs(hash) % IDENTITY_AVATAR_PALETTE.length];
};

const SlaRecipientAvatar: React.FC<{
  identity: ISlaRecipientIdentity;
  name: string;
  size?: number;
}> = ({ identity, name, size = 24 }) => {
  const [hasPhoto, setHasPhoto] = React.useState(false);
  const photoUrl = React.useMemo(() => {
    const email = identity.email.trim();
    return email.includes("@")
      ? `/_layouts/15/userphoto.aspx?size=M&accountname=${encodeURIComponent(email)}`
      : undefined;
  }, [identity.email]);

  React.useEffect(() => {
    setHasPhoto(false);
  }, [photoUrl]);

  const avatarColor = getIdentityAvatarColor(name);
  const fallback = (
    <span
      aria-hidden="true"
      style={{
        alignItems: "center",
        backgroundColor: avatarColor.bg,
        border: `1px solid ${avatarColor.border}`,
        borderRadius: "50%",
        color: avatarColor.text,
        display: "inline-flex",
        flexShrink: 0,
        fontSize: size <= 24 ? "10px" : "11px",
        fontWeight: 700,
        height: `${size}px`,
        justifyContent: "center",
        letterSpacing: "0.2px",
        lineHeight: 1,
        width: `${size}px`,
      }}
    >
      {getInitials(name) || "U"}
    </span>
  );

  if (!photoUrl) return fallback;

  return (
    <span
      aria-hidden="true"
      style={{
        alignItems: "center",
        display: "inline-flex",
        flexShrink: 0,
        height: `${size}px`,
        justifyContent: "center",
        position: "relative",
        width: `${size}px`,
      }}
    >
      {!hasPhoto && fallback}
      <img
        alt=""
        src={photoUrl}
        style={{
          backgroundColor: "#f1f5f9",
          border: "1px solid #cbd5e1",
          borderRadius: "50%",
          display: hasPhoto ? "block" : "none",
          height: `${size}px`,
          objectFit: "cover",
          width: `${size}px`,
        }}
        onError={() => setHasPhoto(false)}
        onLoad={(event) => {
          const image = event.currentTarget;
          setHasPhoto(image.naturalWidth > 1 && image.naturalHeight > 1);
        }}
      />
    </span>
  );
};

export const SlaRecipientIdentityList: React.FC<{
  identities: readonly ISlaRecipientIdentity[];
  emptyLabel: string;
}> = ({ identities, emptyLabel }) => {
  if (!identities.length) return <span>{emptyLabel}</span>;

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: "5px", maxWidth: "100%", minWidth: 0 }}>
      {identities.map((identity, index) => {
        const name = slaRecipientDisplayName(identity);
        return (
          <span
            key={`${identity.email}-${index}`}
            title={name}
            style={{ alignItems: "center", display: "inline-flex", gap: "8px", maxWidth: "100%", minWidth: 0 }}
          >
            <SlaRecipientAvatar identity={identity} name={name} />
            <span style={{ color: "#1e293b", fontSize: "13px", fontWeight: 500, maxWidth: "100%", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {name}
            </span>
          </span>
        );
      })}
    </span>
  );
};

