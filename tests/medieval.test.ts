import { expect, it } from 'vitest';
import { createSettlementSession, createSkin, parseSettlementUrl } from '../src/index.js';

const aldford = async () => parseSettlementUrl(new URLSearchParams(
  'name=Aldford&pop=7000&seed=173566&walls=1&plaza=1&roads=5%3Atown%2C108%3Amain%2C228%3Amain',
));

it('renders Medieval deterministically on the same Aldford survey and frames only the full sheet', async () => {
  const { burg, seedOverride } = await aldford();
  const session = createSettlementSession(burg, { seed: seedOverride });
  const natural = session.renderFull();
  const appearance = { theme: 'medieval' } as const;
  const svg = session.renderFull(appearance);
  expect(svg).toContain('data-medieval="home"');
  expect(svg).toContain('data-medieval="hall"');
  expect(svg.match(/data-medieval="frame"/g)).toHaveLength(1);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  expect(svg.match(/data-building-id="[^"]+"/g)).toEqual(natural.match(/data-building-id="[^"]+"/g));
  expect(session.renderView({ appearance })).not.toContain('data-medieval="frame"');
  expect(session.renderFull(appearance)).toBe(svg);
  expect(natural).not.toContain('data-medieval');
  expect(session.renderFull()).toBe(natural);
});

it('respects an imported house drawing and custom ink', async () => {
  const { burg, seedOverride } = await aldford();
  const skin = createSkin({ version: 1, id: 'test', name: 'Test', glyphs: {
    'sm-city-row-house-a': { body: '<path class="test-house" d="M20 20H44V44Z"/>' },
  } });
  const session = createSettlementSession(burg, { seed: seedOverride, skin });
  const svg = session.renderFull({ theme: 'medieval', style: { smInk: '#123abc' } });
  expect(svg).toContain('class="test-house"');
  expect(svg).toContain('stroke="#123abc"');
});
