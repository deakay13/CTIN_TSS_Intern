const decodeHtmlEntities = (value: string): string => value
  .replace(/&#x([0-9a-f]+);/gi, (_match, hexadecimal: string) =>
    String.fromCodePoint(parseInt(hexadecimal, 16)))
  .replace(/&#(\d+);/g, (_match, decimal: string) =>
    String.fromCodePoint(parseInt(decimal, 10)))
  .replace(/&(quot|amp|lt|gt|nbsp);/gi, (_match, entity: string) => ({
    quot: '"',
    amp: "&",
    lt: "<",
    gt: ">",
    nbsp: " ",
  }[entity.toLowerCase()] || _match));

/**
 * SharePoint returns Multiple lines configured as rich text in an
 * ExternalClass wrapper. The FRM contract stores plain text/JSON, so unwrap only
 * this known transport wrapper at the repository mapping boundary.
 */
export const unwrapSharePointRichText = (value: string): string => {
  const wrapper = /^<div\b[^>]*\bclass=(?:"[^"]*ExternalClass[^"]*"|'[^']*ExternalClass[^']*')[^>]*>([\s\S]*)<\/div>$/i
    .exec(value.trim());
  return wrapper ? decodeHtmlEntities(wrapper[1]).trim() : value;
};
