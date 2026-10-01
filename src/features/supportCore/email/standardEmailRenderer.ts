import type { IStandardEmailModel } from "./standardEmailModel";

/**
 * Escapes characters with HTML entities to prevent markup injection.
 */
export const escapeEmailHtml = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

/**
 * Validates whether a CTA URL uses a safe web protocol (http or https).
 */
export const isValidEmailCtaUrl = (url: unknown): boolean => {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    // Relative or malformed URLs that fail standard parsing
    return /^https?:\/\/[^\s$.?#].[^\s]*$/i.test(trimmed);
  }
};

/**
 * Identifies whether an email content string is already rendered standard HTML.
 */
export const isStandardEmailHtml = (content: unknown): boolean => {
  if (typeof content !== "string") return false;
  return (
    content.includes("tss-standard-email") ||
    /<!DOCTYPE\s+html/i.test(content) ||
    (/<table\b/i.test(content) && /#0078d4/i.test(content))
  );
};

const formatTextParagraphs = (text?: string): string => {
  if (!text || !text.trim()) return "";
  const sanitized = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  const paragraphs = sanitized.split(/\n\s*\n/);
  return paragraphs
    .map((p) => {
      const line = escapeEmailHtml(p.trim()).replace(/\n/g, "<br/>");
      return `<p style="margin: 0 0 14px 0; font-size: 14px; line-height: 1.6; color: #323130;">${line}</p>`;
    })
    .join("");
};

/**
 * Pure TypeScript HTML email renderer compliant with Outlook desktop,
 * Outlook web, and modern mobile clients.
 */
export const renderStandardEmailHtml = (model: IStandardEmailModel): string => {
  const safeTitle = escapeEmailHtml(model.title || "Thông báo hệ thống");
  const safeHeaderTitle = escapeEmailHtml(
    model.headerTitle || "HỆ THỐNG QUẢN LÝ HỖ TRỢ KỸ THUẬT CTIN - TSS",
  );
  const safeBrandName = escapeEmailHtml(model.brandName || "CTIN - TSS");
  const safeGreeting = model.greeting ? escapeEmailHtml(model.greeting) : "";
  const safeIntro = model.intro ? escapeEmailHtml(model.intro) : "";
  const safeFooterNote = escapeEmailHtml(
    model.footerNote ||
      "Đây là email thông báo tự động từ Hệ thống Quản lý Hỗ trợ Kỹ thuật CTIN (TSS). Vui lòng không trả lời trực tiếp email này.",
  );

  const detailRows = (model.details || [])
    .filter((row) => row && (row.label || row.value))
    .map((row) => {
      const label = escapeEmailHtml(row.label);
      const val = escapeEmailHtml(row.value).replace(/\r?\n/g, "<br/>");
      return `
        <tr class="tss-table-row">
          <td class="tss-detail-label" style="width: 35%; padding: 9px 12px; background-color: #f3f2f1; font-weight: 600; color: #323130; font-size: 13px; border: 1px solid #e1dfdd; vertical-align: top;">
            ${label}
          </td>
          <td class="tss-detail-value" style="width: 65%; padding: 9px 12px; background-color: #ffffff; color: #201f1e; font-size: 13px; border: 1px solid #e1dfdd; vertical-align: top; word-break: break-word;">
            ${val}
          </td>
        </tr>`;
    })
    .join("");

  const detailsTableHtml = detailRows
    ? `
      <table class="tss-detail-table" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin: 0 0 20px 0; border: 1px solid #e1dfdd;">
        <tbody>
          ${detailRows}
        </tbody>
      </table>`
    : "";

  let ctaHtml = "";
  if (model.cta && isValidEmailCtaUrl(model.cta.url)) {
    const safeCtaLabel = escapeEmailHtml(model.cta.label || "Xem chi tiết");
    const safeCtaUrl = escapeEmailHtml(model.cta.url.trim());
    ctaHtml = `
      <table class="tss-cta-wrapper" align="center" border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto; border-collapse: separate;">
        <tr>
          <td align="center" bgcolor="#0078d4" style="border-radius: 4px; background-color: #0078d4;">
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeCtaUrl}" style="height:42px;v-text-anchor:middle;width:220px;" arcsize="10%" strokecolor="#0078d4" fillcolor="#0078d4">
              <w:anchorlock/>
              <center style="color:#ffffff;font-family:Segoe UI,Tahoma,sans-serif;font-size:14px;font-weight:bold;">${safeCtaLabel}</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" class="tss-cta-button" style="display: inline-block; padding: 12px 28px; font-family: Segoe UI, Tahoma, Geneva, Verdana, sans-serif; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 4px; background-color: #0078d4; line-height: 1.2;">
              ${safeCtaLabel}
            </a>
            <!--<![endif]-->
          </td>
        </tr>
      </table>`;
  }

  const contentText = model.contentText || "";
  const highlight = model.contentHighlight;
  const highlightIndex = highlight?.text ? contentText.indexOf(highlight.text) : -1;
  let contentParagraphs = formatTextParagraphs(contentText);
  if (highlight && highlightIndex >= 0) {
    // The template remains plain text; only this known excerpt receives styling.
    const before = contentText.slice(0, highlightIndex).replace(/Mô tả:[ \t]*$/i, "");
    const after = contentText.slice(highlightIndex + highlight.text.length);
    contentParagraphs = `${formatTextParagraphs(before)}
      <table class="tss-request-description" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; table-layout:fixed; border-collapse:collapse; margin:8px 0 22px 0;">
        <tr><td bgcolor="#f4f7fb" style="padding:16px; border:1px solid #d8e2ef; border-left:4px solid #0078d4; background-color:#f4f7fb; overflow-wrap:anywhere; word-break:break-word;">
          <h2 style="margin:0 0 12px 0; font-size:14px; line-height:1.5; color:#243a53;">${escapeEmailHtml(highlight.label)}</h2>
          ${formatTextParagraphs(highlight.text)}
        </td></tr>
      </table>
      ${formatTextParagraphs(after)}`;
  }

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="vi" class="tss-standard-email">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <meta name="format-detection" content="telephone=no" />
  <title>${safeTitle}</title>
  <!--[if !mso]><!-->
  <style type="text/css">
    @media only screen and (max-width: 600px) {
      .tss-email-container { width: 100% !important; max-width: 100% !important; }
      .tss-email-content { padding: 16px !important; }
      .tss-email-header { padding: 20px 16px !important; }
      .tss-table-row { display: block !important; width: 100% !important; }
      .tss-detail-label { display: block !important; width: 100% !important; box-sizing: border-box !important; border-bottom: none !important; }
      .tss-detail-value { display: block !important; width: 100% !important; box-sizing: border-box !important; }
      .tss-cta-button { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
  <!--<![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #f4f5f7; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; -webkit-font-smoothing: antialiased;">
  <table width="100%" bgcolor="#f4f5f7" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #f4f5f7; margin: 0; padding: 24px 0;">
    <tr>
      <td align="center" style="padding: 0 12px;">
        <!--[if (gte mso 9)|(IE)]>
        <table align="center" border="0" cellpadding="0" cellspacing="0" width="600" style="width:600px;">
        <tr><td>
        <![endif]-->
        <table align="center" class="tss-email-container" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border-collapse: collapse; border: 1px solid #e1dfdd; border-radius: 4px; overflow: hidden; box-shadow: 0 1.6px 3.6px 0 rgba(0,0,0,0.13), 0 0.3px 0.9px 0 rgba(0,0,0,0.11);">
          <!-- Header Banner (Blue) -->
          <tr>
            <td class="tss-email-header" bgcolor="#0078d4" style="background-color: #0078d4; padding: 24px 20px 20px 20px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #deecf9; text-transform: uppercase; letter-spacing: 0.6px; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
                ${safeHeaderTitle}
              </p>
              <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff; line-height: 1.35; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; text-align: center;">
                ${safeTitle}
              </h1>
            </td>
          </tr>

          <!-- Main Content Surface -->
          <tr>
            <td class="tss-email-content" style="padding: 24px 24px 16px 24px; background-color: #ffffff; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
              ${safeGreeting ? `<p style="margin: 0 0 14px 0; font-size: 15px; font-weight: 600; color: #201f1e;">${safeGreeting}</p>` : ""}
              ${safeIntro ? `<p style="margin: 0 0 18px 0; font-size: 14px; line-height: 1.6; color: #323130;">${safeIntro}</p>` : ""}
              ${detailsTableHtml}
              ${contentParagraphs}
              ${ctaHtml}
            </td>
          </tr>

          <!-- Footer (Gray) -->
          <tr>
            <td bgcolor="#f3f2f1" style="background-color: #f3f2f1; border-top: 1px solid #e1dfdd; padding: 18px 24px; text-align: center; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
              <p style="margin: 0 0 6px 0; font-size: 12px; line-height: 1.5; color: #605e5c;">
                ${safeFooterNote}
              </p>
              <p style="margin: 0; font-size: 11px; color: #a19f9d; text-transform: uppercase; letter-spacing: 0.4px;">
                © ${safeBrandName} • Trung tâm Dịch vụ Kỹ thuật
              </p>
            </td>
          </tr>
        </table>
        <!--[if (gte mso 9)|(IE)]>
        </td></tr>
        </table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
};
