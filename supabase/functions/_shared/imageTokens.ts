// The image token grammar, shared by the ai function and @cache/core. Pure, no imports, so vitest
// and Deno load it as it is. The SQL in 20261216100000_images.sql (image_captions) and
// 20261217100000_images_line_match.sql (image_in_body) mirrors IMAGE_LINE.
//
// A token sits alone on its line:
//   ![caption](cache-image:<uuid>)              in the text
//   ![caption](cache-image:<uuid> "header")     header
//   ![caption](cache-image:<uuid> "attachment") attachment
// The caption escapes `\` and `]` with a backslash and may be empty.

export const IMAGE_LINE =
  /^[ \t]*!\[((?:[^\\\]\n]|\\.)*)\]\(cache-image:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?: "(header|attachment)")?\)[ \t]*\r?$/;

export const unescapeCaption = (raw: string): string => raw.replace(/\\(.)/g, '$1');

/**
 * Every token line replaced by its caption, or dropped when the caption is empty: what cards,
 * titles, search and AI read instead of the token.
 */
export function stripImageTokens(body: string): string {
  if (!body.includes('cache-image:')) return body;
  const out: string[] = [];
  for (const line of body.split('\n')) {
    const m = IMAGE_LINE.exec(line);
    if (!m) out.push(line);
    else if (m[1]) out.push(unescapeCaption(m[1]));
  }
  return out.join('\n');
}
