import { createSkin, SKIN_SLOTS, type SkinDefinition } from './skins.js';

/** Same extracted folder format in browsers and Node. Paths are relative to pack.json.
 * Never resolve a path supplied by a manifest or interpret an SVG as HTML. */
export async function readArtPack(files: ReadonlyMap<string, string>): Promise<SkinDefinition> {
  const manifest = files.get('pack.json');
  if (!manifest) throw Error('Choose the folder containing pack.json.');
  const definition: SkinDefinition = JSON.parse(manifest);
  createSkin(definition);
  const originals = JSON.parse(files.get('natural.json') ?? '{}');
  const encoder = new TextEncoder();
  for (const [file, svg] of files) {
    if (!/\.svg$/i.test(file)) continue;
    const match = /^(?:icons|biomes\/([a-z][a-z0-9-]*))\/(sm-[a-z0-9-]+)(\.sil)?\.svg$/.exec(file);
    if (!match) throw Error(file + ': use icons/<slot>.svg or biomes/<name>/<slot>.svg');
    const [, biome, id, shadow] = match;
    if (!Object.hasOwn(SKIN_SLOTS, id)) throw Error(file + ': unknown slot');
    if (biome && !Object.hasOwn(definition.biomes ?? {}, biome)) throw Error(file + ': declare this biome in pack.json');
    if (!biome && originals[file]) {
      const digest = await crypto.subtle.digest('SHA-256', encoder.encode(svg));
      const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
      if (hex === originals[file]) continue;
    }
    const expected = SKIN_SLOTS[id].viewBox.join(' ');
    const doc = /^\s*(?:<\?xml[^>]*>\s*)?<svg\s+([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(svg);
    const box = doc?.[1].match(/(?:^|\s)viewBox\s*=\s*["']([^"']+)["']/)?.[1];
    if (!doc || box?.trim().split(/[\s,]+/).map(Number).join(' ') !== expected)
      throw Error(file + ': expected an SVG with viewBox="' + expected + '"');
    const style = biome ? definition.biomes![biome] : definition;
    const glyphs = style.glyphs ??= {};
    const glyph = glyphs[id] ??= { body: '' };
    const part = shadow ? 'sil' : 'body';
    if (glyph[part]) throw Error(file + ': duplicate drawing in pack.json');
    // Discard the document wrapper. Only validated elements can reach a renderer.
    glyph[part] = doc[2].trim();
  }
  createSkin(definition);
  return definition;
}
