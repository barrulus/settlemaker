// Regenerate collections in dependency order from a development checkout.
import { execFileSync } from 'node:child_process';

const run = script => execFileSync(process.execPath, [script], { stdio: 'inherit' });
for (const group of ['city', 'village', 'landscape', 'green', 'infrastructure', 'marker']) {
  // The landscape scene sheet embeds freshly drawn village houses.
  run('scripts/build-' + group + '-symbols.mjs');
}
run('scripts/build-runtime-art.mjs');
run('node_modules/typescript/bin/tsc');
run('scripts/build-plan-symbols.mjs');
run('scripts/generate-copperline.mjs');
run('scripts/render-copperline.mjs');
run('scripts/render-symbol-previews.mjs');
run('scripts/index-artwork.mjs');
