// Offline generation only. Flow must build independently of the sibling repo.
// Keep the original command so existing speed refreshes update both tables.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const source = new URL(
  "../../onmyoji-team/src/data/shikigami-base-panels.json",
  import.meta.url,
);
const { schemaVersion, panels } = JSON.parse(await readFile(source, "utf8"));
assert.equal(schemaVersion, 2);
assert.ok(panels.length > 0);

// Newer than the last full panel export. Official get_hero_attr, level 40,
// star 6, awake=1 for SSR, awake=0 for SP/UR. Updated panels take precedence.
const speeds = new Map();
const stats = new Map();
function record(id, speed, base) {
  assert.ok(Number.isSafeInteger(id) && Number.isFinite(speed) && speed > 0);
  speeds.set(id, speed);
  // Do not use disputed panels to infer default endpoints.
  if (!base) {
    stats.delete(id);
    return;
  }
  const row = {};
  for (const key of [
    "attack",
    "hp",
    "defense",
    "crit",
    "critDamage",
    "effectHit",
    "effectResist",
  ]) {
    const value = base[key];
    assert.ok(Number.isFinite(value) && value >= 0);
    const unit = ["attack", "hp", "defense"].includes(key) ? 1 : 100;
    row[key] = Number((value * unit).toFixed(6));
  }
  stats.set(id, row);
}
for (const [id, speed, attack, hp, defense, crit] of [
  [609, 120, 2948, 11962.6, 485.1, 0.1],
  [611, 116, 3135.6, 12076.52, 449.82, 0.12],
  [612, 114, 2760.4, 14810.6, 471.87, 0.1],
  [613, 105, 2653.2, 14696.68, 590.94, 0.1],
]) {
  record(id, speed, {
    attack,
    hp,
    defense,
    crit,
    critDamage: 1.5,
    effectHit: 0,
    effectResist: 0,
  });
}
for (const { heroId, base, innate, level, star, precheckSupported } of panels) {
  assert.ok(level === 40 && star === 6);
  record(heroId, base.speed + innate.speed, precheckSupported ? base : null);
}
for (const [file, table] of [
  ["guideSpeeds", speeds],
  ["guidePanelStats", stats],
]) {
  await writeFile(
    new URL(`../src/data/${file}.json`, import.meta.url),
    JSON.stringify(Object.fromEntries(table), null, 2) + "\n",
  );
}
console.log("Guide base speeds:", speeds.size, "other panels:", stats.size);
