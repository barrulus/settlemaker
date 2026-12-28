import { svgBody, unchanged } from './art-files.js';
import { createSkin, SKIN_SLOTS, type SkinDefinition } from './skins.js';

/** Same extracted folder format in browsers and Node. Paths are relative to pack.json.
 * Never resolve a path supplied by a manifest or interpret an SVG as HTML. */
export async function readArtPack(files: ReadonlyMap<string, string>): Promise<SkinDefinition> {
  const manifest = files.get('pack.json');
  if (!manifest) throw Error('Choose the folder containing pack.json.');
  const definition: SkinDefinition = JSON.parse(manifest);
  createSkin(definition);
  const originals = JSON.parse(files.get('natural.json') ?? '{}');
  for (const [file, svg] of files) {
    if (!/\.svg$/i.test(file)) continue;
    const match = /^(?:icons|biomes\/([a-z][a-z0-9-]*))\/(sm-[a-z0-9-]+)(\.sil)?\.svg$/.exec(file);
    if (!match) throw Error(file + ': use icons/<slot>.svg or biomes/<name>/<slot>.svg');
    const [, biome, id, shadow] = match;
    if (!Object.hasOwn(SKIN_SLOTS, id)) throw Error(file + ': unknown slot');
    if (biome && !Object.hasOwn(definition.biomes ?? {}, biome)) throw Error(file + ': declare this biome in pack.json');
    if (!biome && await unchanged(svg, originals[file])) continue;
    const expected = SKIN_SLOTS[id].viewBox.join(' ');
    const style = biome ? definition.biomes![biome] : definition;
    const glyphs = style.glyphs ??= {};
    const glyph = glyphs[id] ??= { body: '' };
    const part = shadow ? 'sil' : 'body';
    if (glyph[part]) throw Error(file + ': duplicate drawing in pack.json');
    // Discard the document wrapper. Only validated elements can reach a renderer.
    glyph[part] = svgBody(file, svg, expected);
  }
  createSkin(definition);
  return definition;
}
