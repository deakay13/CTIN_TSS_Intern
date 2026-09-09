export function validateTicketCommunicationTransportConfig(endpoint: string, resource: string): { readonly valid: boolean; readonly reason?: string; readonly endpoint?: string; readonly resource?: string } {
  const trimmedEndpoint = endpoint.trim();
  const trimmedResource = resource.trim();

  if (!trimmedEndpoint) {
    return { valid: false, reason: "Chức năng gửi email chưa được cấu hình. Vui lòng liên hệ quản trị viên." };
  }
  if (!trimmedResource) {
    return { valid: false, reason: "Chức năng gửi email chưa được cấu hình đầy đủ. Vui lòng liên hệ quản trị viên." };
  }

  try {
    const parsed = new URL(trimmedEndpoint);

    if (parsed.protocol !== "https:") {
      return { valid: false, reason: "Cấu hình kết nối email không an toàn. Vui lòng liên hệ quản trị viên." };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, reason: "Cấu hình kết nối email không hợp lệ. Vui lòng liên hệ quản trị viên." };
    }
    if (parsed.hash) {
      return { valid: false, reason: "Cấu hình kết nối email không hợp lệ. Vui lòng liên hệ quản trị viên." };
    }

    const signedKeys = new Set(["sig", "signature", "token", "access_token"]);
    let hasSignedSecret = false;
    parsed.searchParams.forEach((_value, key) => {
      if (signedKeys.has(key.toLowerCase())) hasSignedSecret = true;
    });
    if (hasSignedSecret) {
      return { valid: false, reason: "Cấu hình kết nối email không hợp lệ. Vui lòng liên hệ quản trị viên." };
    }

    return { valid: true, endpoint: parsed.toString(), resource: trimmedResource };
  } catch {
    return { valid: false, reason: "Cấu hình kết nối email bị lỗi. Vui lòng liên hệ quản trị viên." };
  }
}
