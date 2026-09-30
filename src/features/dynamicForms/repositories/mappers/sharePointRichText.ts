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

const decodeRepeatedHtmlEntities = (value: string): string => {
  let decoded = value;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const next = decodeHtmlEntities(decoded);
    if (next === decoded) return next;
    decoded = next;
  }
  return decoded;
};

/**
 * SharePoint returns Multiple lines configured as rich text in an
 * ExternalClass wrapper and may encode entities more than once. The FRM contract
 * stores plain text/JSON, so normalize that transport encoding at the mapper.
 */
export const unwrapSharePointRichText = (value: string): string => {
  const wrapper = /^<div\b[^>]*\bclass=(?:"[^"]*ExternalClass[^"]*"|'[^']*ExternalClass[^']*')[^>]*>([\s\S]*)<\/div>$/i
    .exec(value.trim());
  return decodeRepeatedHtmlEntities(wrapper ? wrapper[1] : value).trim();
};
