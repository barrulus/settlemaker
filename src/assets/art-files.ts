const encoder = new TextEncoder();

export async function unchanged(svg: string, hash?: string) {
  if (!hash) return false;
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(svg));
  const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  return hex === hash;
}

// Discard the document wrapper. Validate the fragment before using it.
export function svgBody(file: string, svg: string, expected: string) {
  const doc = /^\s*(?:<\?xml[^>]*>\s*)?<svg\s+([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(svg);
  const box = doc?.[1].match(/(?:^|\s)viewBox\s*=\s*["']([^"']+)["']/)?.[1];
  if (!doc || box?.trim().split(/[\s,]+/).map(Number).join(' ') !== expected)
    throw Error(file + ': expected an SVG with viewBox="' + expected + '"');
  return doc[2].trim();
}
