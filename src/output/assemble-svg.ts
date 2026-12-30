import { resolveFieldBorders, type FieldBorders } from '../appearance/field-borders.js';
import { fieldBorderPlants, hedgeStamp } from './field-borders.js';
import { medievalWaterfront, waterfrontSvg } from './medieval-waterfront.js';
import { medievalWallSvg } from './medieval-walls.js';
import { hasMedievalBuilding, medievalBuilding, medievalTree, medievalFrameSvg } from './medieval.js';
import { HOUSING_VARIANTS } from '../assets/housing-data.js';
import { roundedRingPath } from './rounded-ring.js';
import { roadSurfaceRing } from '../village/road-surface.js';
import { Point } from '../types/point.js';
import { climateProfile } from '../appearance/climates.js';
import { resolveAppearance, themedMaterial } from '../appearance/resolve.js';
import { resolveSkin, type SettlementSkin } from '../assets/skins.js';
import { landscapeHash } from '../assets/landscape-placement.js';
import { recolourRoof, roofColour } from '../assets/architecture-palette.js';
import { greenGround } from '../assets/greens-art.js';
import { farmDetails, wallArtwork, bridgeArtwork } from './artwork.js';
import { ARTWORK_INK, ARTWORK_MANIFEST, ART_TOKENS, artworkBiome, cityGlyph } from '../assets/artwork.js';
import type { Palette } from '../types/interfaces.js';
import type { BuildingFeature, Scene, ScenePoint, SymbolInstance } from '../scene/scene.js';
import type { AssetSet } from '../assets/asset-sets.js';
import { assetSetFor, SETTLEMENT_SET } from '../assets/asset-sets.js';
import { blend, cssHex, themeFrom, type RenderTheme } from './render-theme.js';
import { refinedStyle, resolveVarFallbacks } from '../assets/refined-style.js';
import { linkedBuildingIds } from '../scene/symbol-buildings.js';
import { WALL_GATE_CLEARANCE, wallTowerCanvas } from '../assets/fortification-dimensions.js';
import { artworkPaintRadius } from '../assets/artwork-bounds.js';
import { waterInView } from '../scene/water-view.js';
import { medievalLanding, beachLandingArtwork, fishingJettyArtwork, harbourArtwork } from './harbour-artwork.js';
import { harbourSolidRings } from '../scene/harbours.js';
import { compactRoofStrokes, distantCrown, DisplayRoofs } from './display-detail.js';
import { prepareRoofLighting } from './roof-lighting.js';

const NORMAL_STROKE = 0.15;
const THICK_STROKE = 1.8;

export interface AssembleOptions {
  fieldBorders?: FieldBorders;
  skin?: SettlementSkin;
  skinBiome?: string;
  palette?: Palette;
  /** Keep legacy model geometry while applying the palette's regional colours. */
  paintOnly?: boolean;
  theme?: Partial<RenderTheme>;
  assetSet?: AssetSet;
  clipId?: string;
  symbols?: boolean;
  /** Simplify small native features in interactive views only. */
  displayDetail?: 'overview' | 'adaptive';
  /** CSS pixels per scene unit for display detail and road emphasis. */
  pixelsPerUnit?: number;
  /** Display-only minimum for trunk/approach routes; omitted for full-quality physical exports. */
  overviewRoadMinPixels?: number;
  /** Preserve sub-unit viewport coordinates for adjacent raster tiles. */
  preciseBounds?: boolean;
  /** Omit wholly offscreen native wall motifs/towers without clipping their geometry. */
  cullOffscreenArtwork?: boolean;
}

function fmt(n: number): string { return n.toFixed(2); }
function fmt4(n: number): string { return n.toFixed(4); }

function buildingAttribute(id?: string, ids?: string[]): string {
  const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
  return (id === undefined ? '' : ` data-building-id="${escape(id)}"`)
    + (ids === undefined ? '' : ` data-building-ids="${escape(ids.join(' '))}"`);
}

function glyphTransform(
  at: ScenePoint, scale: number, rotationDeg: number,
  viewBox: [number, number, number, number],
  anchor?: [number, number], scaleY = scale,
): string {
  const n = viewBox[2];        // glyph grid size (64, or 32 for marks)
  const c = n / 2;
  // Scale along local art axes, then rotate the placement about its anchor.
  const [ax, ay] = anchor ?? [c, c];
  return `translate(${fmt(at.x)},${fmt(at.y)}) rotate(${rotationDeg}) scale(${fmt4(scale / n)},${fmt4(scaleY / viewBox[3])}) translate(${-ax},${-ay})`;
}

/** Wells are low street furniture: the building-sized theme displacement can
 * detach their shadow entirely. Keep its direction, bounded by the prop size. */
function propShadowCorrection(symbol: SymbolInstance, offset: RenderTheme['shadowOffset']): string {
  if (!/^sm-well(?:--|$)/.test(symbol.id)) return '';
  // Match the actual parent transform, including its output precision.
  const dx = Number(fmt(offset.dx)), dy = Number(fmt(offset.dy));
  const distance = Math.hypot(dx, dy);
  const limit = 0.1 * Math.min(symbol.scale, symbol.scaleY ?? symbol.scale);
  if (distance <= limit) return '';
  const ratio = limit / distance;
  return `translate(${fmt4(dx * (ratio - 1))},${fmt4(dy * (ratio - 1))}) `;
}

function ringPath(ring: ScenePoint[]): string {
  if (ring.length === 0) return '';
  const parts = [`M${fmt(ring[0].x)},${fmt(ring[0].y)}`];
  for (let i = 1; i < ring.length; i++) parts.push(`L${fmt(ring[i].x)},${fmt(ring[i].y)}`);
  parts.push('Z');
  return parts.join('');
}

function linePath(pts: ScenePoint[]): string {
  if (pts.length === 0) return '';
  const parts = [`M${fmt(pts[0].x)},${fmt(pts[0].y)}`];
  for (let i = 1; i < pts.length; i++) parts.push(`L${fmt(pts[i].x)},${fmt(pts[i].y)}`);
  return parts.join('');
}

/** All theme-derived colors/opacities as rules keyed to the spec groups. */
export function themeToCss(theme: RenderTheme, refined = false): string {
  const rules = [
    `#fields .plot{fill:${theme.fieldFill};stroke:${theme.fieldFurrow};stroke-width:0.2}`,
    `.furrow{stroke:${theme.fieldFurrow};stroke-width:0.15;opacity:0.5}`,
    `#greens > path{fill:${theme.greenFill};stroke:none}`,
    `#greens .park-path{fill:none;stroke:${theme.roadCore};stroke-linecap:round;stroke-linejoin:round}`,
    `#greens use{fill:${theme.treeFill}}`,
    theme.water !== null ? `#water .fill{fill:${theme.water};stroke:none}` : '',
    theme.waterEdge !== null ? `#water .shore{fill:none;stroke:${theme.waterEdge};stroke-width:${fmt(theme.shoreWidth)};stroke-linejoin:round}` : '',
    `#roads path{fill:none;stroke-linecap:round;stroke-linejoin:round}`,
    `#roads .casing{stroke:${theme.roadCasing}}`,
    `#roads .core{stroke:${theme.roadCore}}`,
    `#roads .surface-casing{fill:${theme.roadCasing};stroke:none}`,
    `#roads .surface-core{fill:${theme.roadCore};stroke:none}`,
    `#shadows{fill:${theme.shadowColor};opacity:${fmt(theme.shadowOpacity)};color:${theme.shadowColor}}`,
    `.sm-stone{fill:${theme.smStone};stroke:${theme.smInk};stroke-width:2;stroke-linejoin:round;stroke-linecap:round}`,
    `.sm-timber{fill:${theme.smTimber};stroke:${theme.smInk};stroke-width:2;stroke-linejoin:round;stroke-linecap:round}`,
    `.sm-void{fill:${theme.smVoid};stroke:${theme.smInk};stroke-width:2;stroke-linejoin:round;stroke-linecap:round}`,
    `.sm-mark{fill:${theme.smInk};stroke:none}`,
    `.sm-canopy-a{fill:${theme.smCanopy1};stroke:${theme.smInk};stroke-width:2;stroke-linejoin:round}`,
    `.sm-canopy-b{fill:${theme.smCanopy2};stroke:none}`,
    `.sm-ridge{fill:none;stroke:${theme.smInk};stroke-width:2;stroke-linecap:round}`,
    `.sm-hatch{fill:none;stroke:${theme.smInk};stroke-width:1;opacity:.45}`,
    `.sm-sil{stroke-width:2;stroke-linejoin:round}`,
    `#buildings path{fill:${theme.buildingFill};stroke:${theme.buildingStroke};stroke-width:${fmt(NORMAL_STROKE)}}`,
    `#buildings .pier{stroke-width:${fmt(NORMAL_STROKE * 2)}}`,
    `#landmarks path{fill:${theme.landmarkFill};stroke:${theme.buildingStroke}}`,
    `#landmarks .castle{stroke-width:${fmt(NORMAL_STROKE * 4)}}`,
    `#landmarks .cathedral{stroke-width:${fmt(NORMAL_STROKE * 2)}}`,
    `#landmarks .market{stroke-width:${fmt(NORMAL_STROKE)}}`,
    `#walls > path{fill:none;stroke:${theme.buildingStroke};stroke-width:${fmt(THICK_STROKE)};stroke-linecap:round}`,
    `#walls > circle{fill:${theme.buildingStroke}}`,
    `#walls > .gate{stroke:${theme.buildingStroke};stroke-width:${fmt(THICK_STROKE * 2)};stroke-linecap:butt}`,
  ];
  return rules.filter(r => r && !(refined && r.startsWith('.sm-'))).join('\n');
}

/**
 * Render a Scene to SVG. Consumes ONLY the scene (spec hard rule: the
 * assembler never sees Model). Groups follow the FMG-aligned contract:
 * #fields #greens #water #roads #shadows #buildings #landmarks #walls.
 */
export function assembleSvg(scene: Scene, options: AssembleOptions = {}): string {
  const profile = scene.climate ?? scene.biome;
  const skin = options.skin ? resolveSkin(options.skin, options.skinBiome ?? profile) : undefined;
  const terrain = skin ? skin.landscape.terrain : climateProfile(profile)?.terrain;
  const { city: theme, tokens } = resolveAppearance(scene.biome, options.palette, options.theme, skin, terrain, scene.localBiome);
  if (options.paintOnly && options.palette?.artwork && !options.theme?.shadowOffset) {
    theme.shadowOffset = themeFrom({ ...options.palette, artwork: undefined }).shadowOffset;
  }
  const assets = options.assetSet ?? skin?.assets ?? assetSetFor(scene.biome);
  if(assets.name===SETTLEMENT_SET.name && !options.palette){
    const b=artworkBiome(scene.biome);
    if(!terrain && !options.theme?.buildingFill && !skin?.city.buildingFill)theme.buildingFill=String(ART_TOKENS[`--sm-city-${b}-roof`]);
    if(!options.theme?.landmarkFill && !skin?.city.landmarkFill)theme.landmarkFill=String(ART_TOKENS[`--sm-city-${b}-light`]);
    if(!options.theme?.buildingStroke && !skin?.city.buildingStroke)theme.buildingStroke=String(tokens['--sm-city-roof-ink']);
  }
  const clipId = (options.clipId ?? 'frame-clip').replace(/[^A-Za-z0-9_-]/g, '-');
  const showSymbols = options.symbols !== false;
  const b = scene.bounds;
  const w = b.max_x - b.min_x, h = b.max_y - b.min_y;
  const frame = (value: number) => value.toFixed(options.preciseBounds ? 6 : 1);
  const L = { ...scene.layers, water: waterInView(scene.layers.water, b) };
  const pixels = options.pixelsPerUnit;
  const medieval = !options.paintOnly && options.palette?.artwork === 'medieval';
  const region = artworkBiome(scene.biome);
  const harbours = (L.harbours ?? []).map(h => harbourArtwork(h, theme, medieval, region));
  // The retained scene and normal renderer always keep their original art.
  // Only native, measured features can be simplified in a display request.
  // Limit ornament on the temporary overview even on large screens. Road
  // emphasis and spatial queries still use the real viewport scale.
  const adaptive = options.displayDetail && pixels && !skin && !options.assetSet
    ? (options.displayDetail === 'overview' ? Math.min(pixels, .5) : pixels) : undefined;
  const distant = adaptive !== undefined && adaptive < 1;
  const roofs = adaptive ? new DisplayRoofs(adaptive, theme, scene.biome,
    !!options.palette || options.theme?.buildingFill !== undefined, ringPath) : undefined;
  const renderedBuildings = new Set<string>();
  const visibleSymbols = (showSymbols ? L.symbols : []).filter(s => {
    const meta = (assets.manifest ?? ARTWORK_MANIFEST)[s.id];
    if (!meta) return false;
    if (!assets.glyphs?.[s.id]) return false;            // no glyph asset for this id
    if (meta.footprint !== null) {
      const meters = scene.metersPerUnit ?? 1;
      if (Math.min(s.scale / meta.footprint[0], (s.scaleY ?? s.scale) / meta.footprint[1]) * meters < meta.minScale) return false;
    }
    if (s.zBand === 'structure') {
      for (const id of linkedBuildingIds(s)) renderedBuildings.add(id);
      if (roofs?.add(s)) return false;
    }
    return true;
  });
  const structureSymbols = visibleSymbols.filter(s => s.zBand === 'structure');
  const markSymbols = visibleSymbols.filter(s => s.zBand === 'overlay');

  const usedKinds = [...new Set(L.vegetation.map(v => v.kind))];
  const symbolDefs = usedKinds
    .filter(k => assets.symbols[k] !== undefined)
    .map(k => `<symbol id="asset-${k}" viewBox="-1 -1 2 2">${assets.symbols[k]}</symbol>`)
    .join('');

  const glyphIds = new Set<string>();
  const crowns = new Map<Scene['layers']['vegetation'][number], string>();
  for (const v of L.vegetation) if (assets.glyphs?.[v.kind]) {
    const crown = adaptive ? distantCrown(v.kind, v.scale, adaptive) : undefined;
    if (crown) crowns.set(v, crown);
    else glyphIds.add(v.kind);
  }
  for (const s of visibleSymbols) if (assets.glyphs?.[s.id]) glyphIds.add(s.id);
  if (!distant) {
    for (const f of L.fields) if (f.glyph && assets.glyphs?.[f.glyph]) glyphIds.add(f.glyph);
  }
  const towerId = cityGlyph('castle-tower-round', scene.biome);
  const visibleTowers = (wall: Scene['layers']['walls'][number]) => wall.towers.filter(t => {
    if(wall.gates.some(g=>Math.hypot(t.x-(g.p1.x+g.p2.x)/2,t.y-(g.p1.y+g.p2.y)/2)<WALL_GATE_CLEARANCE))return false;
    // Unmeasured custom glyphs retain the original conservative behaviour.
    if(!options.cullOffscreenArtwork||skin||options.assetSet)return true;
    const radius=artworkPaintRadius(towerId,wallTowerCanvas(wall.large))+.02;
    return t.x+radius>=b.min_x&&t.x-radius<=b.max_x&&t.y+radius>=b.min_y&&t.y-radius<=b.max_y;
  });
  if(L.walls.some(w=>!options.cullOffscreenArtwork||visibleTowers(w).length) && assets.glyphs?.[towerId]) glyphIds.add(towerId);
  const defaultArt = (s: SymbolInstance) => assets.name === SETTLEMENT_SET.name && !skin?.overrides.has(s.id);
  const nativeArtwork = (s: { id: string }) => assets.name === SETTLEMENT_SET.name && !skin?.overrides.has(s.id) && (!options.assetSet || options.assetSet===SETTLEMENT_SET);
  const housing = (s: SymbolInstance) => nativeArtwork(s) && Number.isInteger(s.artworkVariant)
    ? HOUSING_VARIANTS[s.id]?.[s.artworkVariant!] : undefined;
  const projected = (s: SymbolInstance) => medieval && nativeArtwork(s) && ARTWORK_INK[s.id] && hasMedievalBuilding(s.id);
  const projectionId = (s: SymbolInstance) => projected(s)
    ? `-bearing-${s.rotationDeg}-stretch-${(s.scaleY ?? s.scale) / s.scale}`.replaceAll('.', 'p') : '';
  const materialId = (s: SymbolInstance) => `glyph-${s.id}${housing(s) ? `-shape-${s.artworkVariant}` : ''}${defaultArt(s) && s.materialVariant ? `-tone-${s.materialVariant}` : ''}${projectionId(s)}`;
  const shadowId = (s: SymbolInstance) => housing(s) || projected(s) ? `${materialId(s)}-sil` : `glyph-${s.id}-sil`;
  const fixedRoof = !!terrain || options.theme?.buildingFill !== undefined
    || (!options.palette && (skin?.city.buildingFill !== undefined
      || skin?.tokens[`--sm-city-${artworkBiome(scene.biome)}-roof`] !== undefined));
  const roofLighting = new Map<string, NonNullable<ReturnType<typeof prepareRoofLighting>>>();
  const lightRoof = (id: string, body: string, native: boolean): string => {
    if (native && distant) body = compactRoofStrokes(body);
    const lighting = native ? prepareRoofLighting(body, paint => paint.replace(/var\((--[\w-]+),\s*([^)]*)\)/g,
      (_, token: string, fallback: string) => String(tokens[token] ?? (options.palette ? themedMaterial(fallback, options.palette) : fallback))), id) : undefined;
    if (!lighting) return body;
    roofLighting.set(id, lighting);
    return lighting.body;
  };
  const symbolMarkup = (s: SymbolInstance) => {
    const id = materialId(s), lighting = roofLighting.get(id);
    const linked = buildingAttribute(s.buildingId, s.buildingIds);
    const glyph = assets.glyphs![s.id];
    const transform = glyphTransform(s.at, s.scale, s.rotationDeg, glyph.viewBox, glyph.anchor, s.scaleY);
    const stretch = ((s.scaleY ?? s.scale) / glyph.viewBox[3]) / (s.scale / glyph.viewBox[2]);
    return lighting?.uses
      ? `<g${linked} transform="${transform}">${lighting.uses(s.rotationDeg, theme.shadowOffset, stretch)}</g>`
      : `<use href="#${id}"${linked}${lighting?.attributes(s.rotationDeg, theme.shadowOffset, stretch) ?? ''} transform="${transform}"/>`;
  };
  const materialDefs = [...new Map(visibleSymbols.filter(s => defaultArt(s) && (s.materialVariant || housing(s) || projected(s))).map(s => [materialId(s), s])).entries()]
    .map(([id, s]) => {
      const glyph = assets.glyphs![s.id];
      const stretch = ((s.scaleY ?? s.scale) / glyph.viewBox[3]) / (s.scale / glyph.viewBox[2]);
      const elevation = projected(s) ? medievalBuilding(s.id, ARTWORK_INK[s.id].bounds,
        s.artworkVariant ?? s.materialVariant ?? 0, theme, s.rotationDeg * Math.PI / 180, stretch, region) : undefined;
      const art = elevation ?? housing(s) ?? glyph;
      return `<g id="${id}">${lightRoof(id, fixedRoof ? art.body : recolourRoof(art.body, scene.biome, s.materialVariant ?? 0), nativeArtwork(s))}</g>`
        + (elevation || housing(s)?.sil ? `<g id="${id}-sil">${art.sil}</g>` : '');
    }).join('');
  const glyphDefs = [...glyphIds].map(id => {
    const g = assets.glyphs![id];
    // Plain groups have no viewport: the instance transform alone sets size.
    // Width/height on <symbol> is insufficient in renderers whose <use>
    // defaults to the enclosing viewport. This is the village renderer's rule.
    return `<g id="glyph-${id}">${lightRoof(`glyph-${id}`, g.body, nativeArtwork({ id }))}</g>`
      + (g.sil ? `<g id="glyph-${id}-sil">${g.sil}</g>` : '');
  }).join('');

  // 15°-quantized angle buckets actually used by field plots, so we only
  // emit the pattern defs the document needs.
  const bucketOf = (a: number): number => ((Math.round(a / 15) * 15) % 180 + 180) % 180;
  const usedBuckets = [...new Set(L.fields.filter(f=>!f.glyph||!assets.glyphs?.[f.glyph]).map(f => bucketOf(f.angleDeg)))].sort((a, b) => a - b);
  const fieldPattern = assets.patterns?.field;
  const patternDefs = fieldPattern
    ? usedBuckets
      .map(bucket => `<pattern id="${clipId}-field-a${bucket}" patternUnits="userSpaceOnUse" width="${fieldPattern.width}" height="${fieldPattern.height}" patternTransform="rotate(${bucket})">${fieldPattern.content}</pattern>`)
      .join('')
    : '';

  const nativePatternId = (f: Scene['layers']['fields'][number]) => `${clipId}-${f.glyph}-a${bucketOf(f.angleDeg)}`;
  const nativeFields = distant ? [] : L.fields.filter(f=>f.glyph && assets.glyphs?.[f.glyph]);
  const nativePatterns = [...new Map(nativeFields.map(f=>[nativePatternId(f),f])).values()].map(f=>{
    const g=assets.glyphs![f.glyph!], pitch=16/(scene.metersPerUnit??1), k=pitch/g.viewBox[2];
    return `<pattern id="${nativePatternId(f)}" patternUnits="userSpaceOnUse" width="${fmt4(pitch)}" height="${fmt4(pitch)}" patternTransform="rotate(${bucketOf(f.angleDeg)})"><use href="#glyph-${f.glyph}" transform="scale(${fmt4(k)})"/></pattern>`;
  }).join('');
  // Reuse road materials so themed/skin cities retain their palette. No lawn
  // under dense housing; explicit gardens remain separate overlays.
  const yardFill = /^#[0-9a-f]{6}$/i.test(theme.roadCore) && /^#[0-9a-f]{6}$/i.test(theme.roadCasing)
    ? cssHex(blend(parseInt(theme.roadCore.slice(1),16),parseInt(theme.roadCasing.slice(1),16),.22)) : theme.roadCore;
  const pavingId = `${clipId}-paving`;
  const pavingPitch = 1/(scene.metersPerUnit??1);
  const paving = `<pattern id="${pavingId}" patternUnits="userSpaceOnUse" width="${11*pavingPitch}" height="${9*pavingPitch}" patternTransform="scale(1)"><g transform="scale(${pavingPitch})" fill="none" stroke="${theme.roadCasing}" stroke-width=".07" opacity=".18"><path d="M1,1.2l1.8,-.1 .15,1.1 M6.5,3.4l2,.2 -.1,1.1 M3.5,6.4l1.6,-.15 M8.7,7.3l-.1,1.2 -1.5,.1"/></g></pattern>`;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${frame(b.min_x)} ${frame(b.min_y)} ${frame(w)} ${frame(h)}">`);
  parts.push(`<defs><clipPath id="${clipId}"><rect x="${frame(b.min_x)}" y="${frame(b.min_y)}" width="${frame(w)}" height="${frame(h)}"/></clipPath>${patternDefs}${nativePatterns}${symbolDefs}${glyphDefs}${materialDefs}${paving}</defs>`);
  parts.push(`<style>\n${themeToCss(theme, assets.refined)}\n${assets.refined ? refinedStyle(tokens) : ''}\n</style>`);
  // data-bg contract with cropSvgToTile: attribute markup + inline fill.
  parts.push(`<rect data-bg="paper" x="${frame(b.min_x)}" y="${frame(b.min_y)}" width="${frame(w)}" height="${frame(h)}" fill="${theme.paper}"/>`);

  if (L.fields.length > 0) {
    parts.push('<g id="fields">');
    for (const f of L.fields) {
      parts.push(`<path class="plot" d="${ringPath(f.ring)}"/>`);
    }
    if (!distant && (fieldPattern || nativeFields.length)) {
      for (const [fieldIndex, f] of L.fields.entries()) {
        if (f.hatch === false) continue;
        const bucket = bucketOf(f.angleDeg);
        if(f.glyph && assets.glyphs?.[f.glyph]) {
          parts.push(`<path data-field-glyph="${f.glyph}" d="${ringPath(f.ring)}" fill="url(#${nativePatternId(f)})"/>`);
          parts.push(farmDetails(f.ring,f.glyph,1/(scene.metersPerUnit??1),`${clipId}-${fieldIndex}`));
          continue;
        }
        if (fieldPattern) parts.push(`<path class="hatch" d="${ringPath(f.ring)}" fill="url(#${clipId}-field-a${bucket})"/>`);
      }
    }
    if (!options.paintOnly) {
      const pattern = resolveFieldBorders(profile, scene.localBiome, options.fieldBorders);
      const plants = fieldBorderPlants(L.fields.map(f => f.ring), scene.seed, pattern);
      if (plants.length) {
        const stamps = new Map<string, string>();
        const uses = plants.map(({ x, y, r, tree, variant }) => {
          const id = clipId + (tree ? '-border-tree-' : '-hedge-') + variant;
          if (!stamps.has(id)) {
            const layers = tree ? medievalTree(variant, theme.treeFill, false) : hedgeStamp(variant, theme.treeFill);
            stamps.set(id, '<g id="' + id + '">' + layers.map(p =>
              `<path d="${p.d}" fill="${p.fill}" stroke-width="${p.width}"/>`).join('') + '</g>');
          }
          return `<use href="#${id}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(r)})"/>`;
        });
        parts.push(`<g data-field-borders="${pattern}" stroke="${theme.smInk}" stroke-linejoin="round"><defs>`,
          ...stamps.values(), '</defs>', uses.join(''), '</g>');
      }
    }
    parts.push('</g>');
  }

  if (L.ground?.length || L.greens.some(g=>g.surface==='paved'&&g.purpose==='private')) {
    parts.push('<g id="urban-ground">');
    for(const g of [...L.ground??[],...L.greens.filter(g=>g.surface==='paved'&&g.purpose==='private')]) {
      parts.push(`<path data-surface="paved" d="${ringPath(g.ring)}" fill="${yardFill}" stroke="none"/>`);
      if (!distant) parts.push(`<path d="${ringPath(g.ring)}" fill="url(#${pavingId})" stroke="none"/>`);
    }
    parts.push('</g>');
  }

  if (L.greens.length > 0 || L.vegetation.length > 0) {
    parts.push('<g id="greens">');
    // Inherit ground paint once across neighbouring elements. Independent
    // paths preserve shared-edge antialiasing and the order of park walks.
    const greens: string[] = [];
    const flushGreens = () => {
      if (greens.length) parts.push(greenGround(greens, scene.biome, { unit: .6 }));
      greens.length = 0;
    };
    for (const g of L.greens) {
      if (g.surface === 'paved') continue;
      const d = ringPath(g.ring);
      if (distant) greens.push(d);
      else parts.push(greenGround(d, scene.biome, { unit: .6 }));
      if (g.paths?.length) flushGreens();
      for (const path of g.paths ?? []) parts.push(`<path class="park-path" d="${linePath(path)}" stroke-width="${fmt(g.pathWidth ?? 0.7)}"/>`);
    }
    flushGreens();
    for (const v of L.vegetation) {
      if (assets.glyphs?.[v.kind] || !assets.symbols[v.kind]) continue; // canopy, or unavailable
      const s = v.scale;
      parts.push(`<use href="#asset-${v.kind}" x="${fmt(-1)}" y="${fmt(-1)}" width="2" height="2" transform="translate(${fmt(v.at.x)},${fmt(v.at.y)}) scale(${fmt(s / 2)}) rotate(${v.rotationDeg})"/>`);
    }
    parts.push('</g>');
  }

  if (theme.water !== null && L.water.rings.length > 0) {
    const d = L.water.rings.map(ringPath).join(' ');
    parts.push(`<g id="water" clip-path="url(#${clipId})">`);
    parts.push(`<path class="fill" d="${d}" fill-rule="evenodd"/>`);
    const shore = L.water.shorelines?.map(linePath).join(' ') ?? d;
    if (theme.waterEdge !== null && shore) parts.push(`<path class="shore" d="${shore}"/>`);
    parts.push('</g>');
  }

  if (harbours.length) parts.push(`<g id="harbour-ground" clip-path="url(#${clipId})">${harbours.map(h=>h.ground).join('')}</g>`);

  if (L.roads.length > 0 || L.greens.some(g => g.surface === 'paved')) {
    // Roads/arteries/streets no longer expand computeLocalBounds (they're
    // allowed to run off the settlement's frame), so they need an explicit
    // clip — don't rely on the outermost <svg>'s UA-default overflow:hidden,
    // which a consumer's CSS reset can override.
    const landMask=`${clipId}-road-land`;
    if(L.water.rings.length)parts.push(`<defs><mask id="${landMask}" maskUnits="userSpaceOnUse" x="${b.min_x}" y="${b.min_y}" width="${w}" height="${h}"><rect x="${b.min_x}" y="${b.min_y}" width="${w}" height="${h}" fill="white"/><path d="${L.water.rings.map(ringPath).join(' ')}" fill="black" fill-rule="evenodd"/>${harbourSolidRings(L.harbours).map(r=>`<path d="${ringPath(r)}" fill="white"/>`).join('')}</mask></defs>`);
    parts.push(`<g id="roads" clip-path="url(#${clipId})"${L.water.rings.length?` mask="url(#${landMask})"`:''}>`);
    const lanes = L.roads.filter(r => !r.access).map(r => {
      const key = r.kind === 'artery' ? 'arteryWidth' : r.kind === 'road' ? 'roadWidth' : undefined;
      const explicitWidth = key ? options.theme?.[key] ?? (!options.palette ? skin?.city[key] : undefined) : undefined;
      const width = explicitWidth ?? r.width ?? (r.kind === 'artery' ? theme.arteryWidth : theme.roadWidth);
      const important = r.role === 'trunk' || r.role === 'approach' || (!r.role && r.kind !== 'alley');
      const minimum = important && pixels && options.overviewRoadMinPixels ? options.overviewRoadMinPixels / pixels : 0;
      const paintedWidth = Math.max(width, minimum);
      const taper = r.taper?.map(w => w < (r.width ?? width) ? Math.min(w, paintedWidth) : paintedWidth);
      const surface = taper ? (inset: number) => ringPath(roadSurfaceRing(r.path.map(p => new Point(p.x, p.y)),
        paintedWidth, taper[0], taper[1], inset)) : undefined;
      return {
        surface,
        // Surveyed inner-city routes read against the paved block ground.
        // Paint their whole reserved width without an outlined border.
        outlined: r.width===undefined || !r.role || r.role==='approach',
        path: linePath(r.path),
        width: Math.max(width, minimum),
        reserved: r.width !== undefined && explicitWidth === undefined,
      };
    });
    for (const lane of lanes) {
      if (!lane.outlined) continue;
      if (lane.surface) { parts.push(`<path class="surface-casing" d="${lane.surface(0)}"/>`); continue; }
      parts.push(`<path class="casing" d="${lane.path}" stroke-width="${fmt(lane.reserved ? lane.width : lane.width + theme.casingDelta * 2)}"/>`);
    }
    for (const lane of lanes) {
      if (lane.surface) { parts.push(`<path class="surface-core" d="${lane.surface(lane.outlined ? theme.casingDelta : 0)}"/>`); continue; }
      parts.push(`<path class="core" d="${lane.path}" stroke-width="${fmt(lane.outlined && lane.reserved ? Math.max(lane.width * .7, lane.width - theme.casingDelta * 2) : lane.width)}"/>`);
    }
    for (const g of L.greens.filter(g => g.surface === 'paved' && g.purpose !== 'private')) {
      parts.push(`<path class="surface-core" data-surface="paved" d="${roundedRingPath(g.ring)}"/>`);
      // The same-colour rounded edge covers road casings at the join.
      parts.push(`<path class="core" d="${roundedRingPath(g.ring)}" stroke-width="${fmt(theme.casingDelta * 2)}"/>`);
    }
    for (const r of L.roads.filter(r => r.access)) parts.push(`<path class="core" data-access="${(r.id ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)}" d="${linePath(r.path)}" stroke-width="${fmt(r.width ?? .8)}"/>`);
    parts.push('</g>');
  }

  for (const p of L.piers) if (p.kind === 'beach-landing') parts.push(medieval ? medievalLanding(p.ring, theme, true, region) : beachLandingArtwork(p.ring, theme));
  const jetties = L.piers.filter(p => p.kind === 'fishing-jetty');
  if (jetties.length) parts.push(`<g id="fishing-jetties" clip-path="url(#${clipId})">${jetties.map(p => medieval ? medievalLanding(p.ring, theme, false, region) : fishingJettyArtwork(p.ring, theme)).join('')}</g>`);
  if (L.bridges?.length) {
    parts.push('<g id="bridges">');
    for (const { id, path, width } of L.bridges) {
      parts.push(`<g data-bridge="${id}">`);
      if (medieval) {
        const art = medievalWaterfront(theme, region);
        for (let i = 1; i < path.length; i++) art.bridge(path[i - 1], path[i], width);
        parts.push(waterfrontSvg(art));
      } else parts.push(bridgeArtwork(path, width, scene.biome, true));
      parts.push('</g>');
    }
    parts.push('</g>');
  }

  // An explicitly unsuccessful fit retains semantic geometry, not a coloured
  // placeholder or its shadow. Polygon-only exports still show every footprint.
  const hideBacked = (b: BuildingFeature): boolean =>
    (b.glyphBacked === false && showSymbols && assets.glyphs !== undefined)
    || (b.glyphBacked === true && b.id !== undefined && renderedBuildings.has(b.id));

  const shadowable = L.buildings.filter(b => !hideBacked(b));
  if (shadowable.length > 0 || structureSymbols.length > 0 || roofs?.size) {
    const { dx, dy } = theme.shadowOffset;
    parts.push(`<g id="shadows" transform="translate(${fmt(dx)},${fmt(dy)})">`);
    if (roofs?.size) parts.push(roofs.shadows());
    for (const bld of shadowable) parts.push(`<path${buildingAttribute(bld.id)} d="${ringPath(bld.ring)}"/>`);
    for (const s of structureSymbols) {
      if (!assets.glyphs![s.id].sil) continue;
      parts.push(`<use href="#${shadowId(s)}"${buildingAttribute(s.buildingId, s.buildingIds)} transform="${propShadowCorrection(s, theme.shadowOffset)}${glyphTransform(s.at, s.scale, s.rotationDeg, assets.glyphs![s.id].viewBox, assets.glyphs![s.id].anchor, s.scaleY)}"/>`);
    }
    parts.push('</g>');
  }

  const roofStyle = (bld: BuildingFeature): string => {
    if(terrain||assets.name!==SETTLEMENT_SET.name||options.palette||options.theme?.buildingFill||skin?.city.buildingFill||!bld.ring.length)return '';
    const p=bld.ring[0],roll=landscapeHash(Math.round(p.x*10),Math.round(p.y*10),0x524f4f46);
    return roll<.45?'':` style="fill:${roofColour(scene.biome,1+Math.floor((roll-.45)/.55*4))}"`;
  };
  if (roofs?.size) parts.push(roofs.paint());
  const ordinary = shadowable.filter(x => !x.landmark);
  if (ordinary.length > 0 || L.piers.length > 0) {
    parts.push('<g id="buildings">');
    for (const bld of ordinary) parts.push(`<path class="${bld.kind}"${buildingAttribute(bld.id)}${bld.landmark?'':roofStyle(bld)} d="${ringPath(bld.ring)}"/>`);
    for (const pier of L.piers) if (!pier.harbourId && !pier.kind) parts.push(medieval ? medievalLanding(pier.ring, theme) : `<path class="pier" d="${ringPath(pier.ring)}"/>`);
    parts.push('</g>');
  }

  const landmarks = shadowable.filter(x => x.landmark);
  if (landmarks.length > 0) {
    parts.push('<g id="landmarks">');
    for (const bld of landmarks) parts.push(`<path class="${bld.kind}"${buildingAttribute(bld.id)}${bld.landmark?'':roofStyle(bld)} d="${ringPath(bld.ring)}"/>`);
    parts.push('</g>');
  }

  if (structureSymbols.length > 0) {
    parts.push('<g id="symbols">');
    // Curtain-wall kit pieces run underneath the taller towers they join,
    // including when a wall's centre lies farther south than its tower.
    const structureOrder = (s: SymbolInstance) => ARTWORK_MANIFEST[s.id]?.family === 'castle-wall' ? 0 : 1;
    for (const s of [...structureSymbols].sort((a, b) => structureOrder(a) - structureOrder(b) || a.at.y - b.at.y)) {
      parts.push(symbolMarkup(s));
    }
    parts.push('</g>');
  }

  if (harbours.length) parts.push(`<g id="harbour-fixtures" clip-path="url(#${clipId})">${harbours.map(h=>h.fixtures).join('')}</g>`);

  if (L.walls.length > 0) {
    parts.push('<g id="walls">');
    for (const wallF of L.walls) {
      if (medieval && nativeArtwork({ id: towerId })) {
        parts.push(medievalWallSvg(wallF, theme, region));
        continue;
      }
      if(assets.name===SETTLEMENT_SET.name){
        parts.push(wallArtwork(wallF,scene.biome,options.cullOffscreenArtwork?b:undefined,L.roads));
        const g=assets.glyphs?.[towerId];
        if(g && (!wallF.material || wallF.material === 'curtain'))for(const t of visibleTowers(wallF)){
          // Leave real gate openings clear, even where a legacy tower coincides with a gate vertex.
          parts.push(symbolMarkup({id:towerId,at:t,scale:wallTowerCanvas(wallF.large),rotationDeg:0,zBand:'structure'}));
        }
        continue;
      }
      for (const pl of wallF.polylines) parts.push(`<path d="${linePath(pl)}"/>`);
      for (const gate of wallF.gates) {
        parts.push(`<line class="gate" x1="${fmt(gate.p1.x)}" y1="${fmt(gate.p1.y)}" x2="${fmt(gate.p2.x)}" y2="${fmt(gate.p2.y)}"/>`);
      }
      const r = THICK_STROKE * (wallF.large ? 1.5 : 1);
      for (const t of wallF.towers) {
        parts.push(`<circle cx="${fmt(t.x)}" cy="${fmt(t.y)}" r="${fmt(r)}"/>`);
      }
    }
    parts.push('</g>');
  }

  const canopy = L.vegetation.filter(v => assets.glyphs?.[v.kind] !== undefined);
  if (canopy.length > 0) {
    parts.push('<g id="canopy">');
    const plant = `--sm-landscape-${artworkBiome(scene.biome)}`;
    const leaf = tokens[plant + '-leaf'] ?? theme.treeFill;
    const shade = tokens[plant + '-dark'] ?? theme.smInk;
    const light = tokens[plant + '-light'] ?? theme.smCanopy2;
    const drawnTrees = new Set<string>();
    for (const v of [...canopy].sort((a, b) => a.at.y - b.at.y)) {
      const glyph = assets.glyphs![v.kind];
      if (medieval && nativeArtwork({ id: v.kind }) && ARTWORK_MANIFEST[v.kind]?.layer === 'tree') {
        if (!drawnTrees.has(v.kind)) {
          drawnTrees.add(v.kind);
          const seed = v.kind.split('').reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 0);
          const tree = medievalTree(seed, String(leaf), /pine|spruce/.test(v.kind), v.kind);
          parts.push(`<defs><g id="tree-${v.kind}" data-medieval="tree" stroke="${theme.smInk}" stroke-linejoin="round">`,
            ...tree.map(p => `<path d="${p.d}" fill="${p.fill}" stroke-width="${p.width}"/>`), '</g></defs>');
        }
        parts.push(`<use href="#tree-${v.kind}" transform="translate(${fmt(v.at.x)} ${fmt(v.at.y)}) scale(${fmt(v.scale / 2)})"/>`);
        continue;
      }
      const transform = glyphTransform(v.at, v.scale, v.rotationDeg, glyph.viewBox, glyph.anchor);
      const crown = crowns.get(v);
      parts.push(crown ? `<g transform="${transform}" fill="${leaf}" stroke="${shade}" color="${light}" stroke-width="3">${crown}</g>`
        : `<use href="#glyph-${v.kind}" transform="${transform}"/>`);
    }
    parts.push('</g>');
  }

  if (markSymbols.length > 0) {
    parts.push('<g id="marks">');
    for (const s of [...markSymbols].sort((a, b) => a.at.y - b.at.y)) {
      parts.push(symbolMarkup(s));
    }
    parts.push('</g>');
  }

  // A viewport tile has no page edges of its own.
  if (medieval && !options.cullOffscreenArtwork) {
    parts.push(medievalFrameSvg(b.min_x, b.min_y, w, h, theme.smInk));
  }
  parts.push('</svg>');
  return resolveVarFallbacks(parts.join('\n'), tokens, options.palette ? color => themedMaterial(color, options.palette!) : undefined);
}
