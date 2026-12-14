import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

process.on('uncaughtException', error => { console.error(error.message); process.exit(1); });

const source = await readFile(new URL('../src/modules/circuitLayout.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } });
const { createBoardLayout, createSignalRoute, overlaps, STATION_PITCH, COMPONENT_CLEARANCE, ROUTE_HALF_WIDTH } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const stops = Array.from({ length: 9 }, (_, i) => ({ x: i % 2 ? -1.6 : 2.2, y: i * STATION_PITCH, side: i % 2 ? -1 : 1, name: `Station ${i}`, label: `U${i}` }));
const parts = createBoardLayout(stops);
assert.equal(new Set(parts.map(p => p.reference)).size, parts.length, 'Unique component references');
assert.deepEqual(createBoardLayout(stops), parts, 'Layout must be deterministic');
for (let i = 0; i < parts.length; i++) {
  const part = parts[i];
  assert(part.w > 0 && part.d > 0);
  assert(Math.abs(part.x) + part.w / 2 < 18, 'Footprint stays on board');
  for (let j = i + 1; j < parts.length; j++) assert(!overlaps(part, parts[j]), `${part.reference} overlaps ${parts[j].reference}`);
}
// Ensure the clearance check includes component leads, not only body centres.
const example = parts[0];
assert(overlaps(example, { ...example, x: example.x + example.w + COMPONENT_CLEARANCE / 2 }));
assert(!overlaps(example, { ...example, x: example.x + example.w + COMPONENT_CLEARANCE * 2 }));
// The signal bus must never run over a footprint, whichever side each chapter's text sits on.
// [1,1,-1,1,-1,1,-1,1,1] matches the data-side pattern in index.html.
const ROUTE_CLEARANCE = .12;
for (const sides of [[1, 1, -1, 1, -1, 1, -1, 1, 1], stops.map(s => s.side), stops.map(s => -s.side)]) {
  const sidedStops = stops.map((s, i) => ({ ...s, side: sides[i] }));
  const sidedParts = createBoardLayout(sidedStops);
  const route = createSignalRoute(sidedStops);
  for (let i = 1; i < route.length; i++) {
    const [[ax, ay], [bx, by]] = [route[i - 1], route[i]];
    for (let t = 0; t <= 1; t += .001) {
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      for (const p of sidedParts) {
        const dx = Math.max(0, Math.abs(x - p.x) - p.w / 2), dy = Math.max(0, Math.abs(y - p.y) - p.d / 2);
        assert(Math.hypot(dx, dy) >= ROUTE_HALF_WIDTH + ROUTE_CLEARANCE, `Signal bus crosses ${p.reference} (sides ${sides.join(',')})`);
      }
    }
  }
}
console.log(`PASS: ${parts.length} component footprints across 9 stations; no overlaps, ${COMPONENT_CLEARANCE} minimum clearance, stable placement, unique references; signal bus clear of every footprint by ${ROUTE_CLEARANCE}.`);
