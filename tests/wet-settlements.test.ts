import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSettlementSession, decodeBurgParam } from '../src/index.js';

// These original Five Fords surveys cover two different physical planners.
it.each(['warrickden', 'ailinerava'])('houses %s and renders finite overview and export bounds', async name => {
  const payload = readFileSync(new URL(`./fixtures/${name}.txt`, import.meta.url), 'utf8').trim();
  const { burg, seed } = await decodeBurgParam(payload);
  const session = createSettlementSession(burg, { seed });
  expect(session.metadata.residents.assigned).toBe(burg.population);
  expect(Object.values(session.metadata.originalBounds).every(Number.isFinite)).toBe(true);
  for (const svg of [session.renderFull(), session.renderView({ width: 1200, detail: 'overview' })]) {
    expect(svg).toContain('</svg>');
    expect(svg).not.toMatch(/NaN|Infinity/);
  }
});
