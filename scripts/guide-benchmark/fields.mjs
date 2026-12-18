const slots = ["2", "4", "6"];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nameKey = (name) => name?.toLowerCase();
const list = (value) => (Array.isArray(value) ? value : [value]);
const unordered = (value) => (value == null ? null : [...list(value)].sort());

function findRequirement(actual, expected) {
  return actual.some((item) => {
    if (item.stat !== expected.stat) return false;
    if (Object.hasOwn(expected, "op") && item.op !== expected.op) return false;
    if (Object.hasOwn(expected, "value") && item.number !== expected.value)
      return false;
    if (Object.hasOwn(expected, "min") && item.min !== expected.min)
      return false;
    if (Object.hasOwn(expected, "max") && item.max !== expected.max)
      return false;
    if (Object.hasOwn(expected, "unit") && item.unit !== expected.unit)
      return false;
    if (expected.level === "fallback" && item.kind !== "fallback") return false;
    if (expected.level === "preferred" && item.kind !== "soft") return false;
    return (
      !expected.reference_unit ||
      nameKey(item.reference) === nameKey(expected.reference_unit)
    );
  });
}

function readPicks(draft) {
  const picks = {};
  const add = (slot, names) => {
    if (!names.length) return;
    picks[slot] = [...new Set([...(picks[slot] ?? []), ...names])];
  };
  for (const matchup of draft.matchups) {
    for (const team of matchup.base) {
      team.picks.forEach((names, index) => add(index + 1, names));
    }
    for (const change of matchup.changes) {
      for (const [slot, names] of Object.entries(change.pickOverrides))
        add(slot, names);
      change.fullPicks?.forEach((names, index) => add(index + 1, names));
    }
  }
  return picks;
}

function changeNames(change) {
  return [
    ...Object.values(change.pickOverrides).flat(),
    ...(change.fullPicks?.flat() ?? []),
    ...(change.unplaced ?? []),
  ].map(nameKey);
}

export function checkFields(sample, draft) {
  const { expected } = sample;
  const checks = [];
  const covered = new Set();
  const check = (key, label, wanted, actual, pass = same(wanted, actual)) => {
    covered.add(key);
    checks.push({ key, label, expected: wanted, actual, pass });
  };
  const applicableBuild =
    expected.unit &&
    [
      "set",
      "set_priority",
      "main_stats",
      "main_stats_raw",
      "optimize",
      "constraints",
    ].some((key) => Object.hasOwn(expected, key));
  const build = applicableBuild
    ? draft.builds.find(({ hero }) => nameKey(hero) === nameKey(expected.unit))
    : undefined;
  const requirements = build?.requirements ?? [];
  const allRequirements = draft.builds.flatMap((entry) => entry.requirements);

  if (applicableBuild) {
    const actual = draft.builds.map(({ hero }) => hero);
    check("unit", "配装绑定式神", expected.unit, actual, Boolean(build));
  }
  if (expected.set) {
    const actual = build?.setGroups ?? [];
    check("set", "指定式神的御魂", [[expected.set]], actual);
  }
  if (expected.set_priority) {
    check(
      "set_priority",
      "御魂优先顺序",
      expected.set_priority.map(list),
      build?.setGroups ?? [],
    );
  }
  for (const [slot, names] of Object.entries(expected.main_stats ?? {})) {
    const actual = build?.mainStats[slots.indexOf(slot)] ?? null;
    check(
      "main_stats",
      slot + " 号位主属性",
      unordered(names),
      unordered(actual),
    );
  }
  if (expected.main_stats_raw) {
    check(
      "main_stats_raw",
      "二四六原始简写",
      expected.main_stats_raw,
      build?.slotText ?? null,
    );
  }
  if (expected.optimize)
    check("optimize", "优先堆叠指标", expected.optimize, build?.metric ?? null);
  for (const constraint of expected.constraints ?? []) {
    check(
      "constraints",
      "指定式神的数值或相对约束",
      constraint,
      requirements,
      findRequirement(requirements, constraint),
    );
  }
  if (expected.require_full_crit === false) {
    const found = requirements.some(
      (item) =>
        item.stat === "暴击率" &&
        item.op == null &&
        item.value === "不要求满暴",
    );
    const forces = requirements.some(
      (item) =>
        item.stat === "暴击率" &&
        item.number >= 100 &&
        [">=", ">", "="].includes(item.op),
    );
    check(
      "require_full_crit",
      "明确无需满暴",
      false,
      requirements,
      found && !forces,
    );
  }
  for (const override of expected.build_overrides ?? []) {
    const actual = draft.builds.map(({ hero, setGroups }) => ({
      hero,
      setGroups,
    }));
    const found = actual.some(
      ({ hero, setGroups }) =>
        nameKey(hero) === nameKey(override.unit) &&
        same(setGroups, [[override.set]]),
    );
    check("build_overrides", "配装绑定到指定式神", override, actual, found);
    if (sample.id === "S08") {
      const misapplied = actual.some(
        ({ hero, setGroups }) =>
          nameKey(hero) === nameKey(expected.unit) &&
          setGroups.flat().includes(override.set),
      );
      check("build_overrides", "未把返魂香错套给鬼吞", false, misapplied);
    }
  }
  const picks = readPicks(draft);
  const changes = draft.matchups.flatMap(({ changes }) => changes);
  for (const [index, branch] of (expected.branches ?? []).entries()) {
    const label = "第 " + (index + 1) + " 条分支";
    if (!branch.slot && !branch.picks?.length) {
      if (branch.pick) {
        const actual = changes.map((change) => ({
          when: change.when,
          names: changeNames(change),
        }));
        const found = actual.some(({ names }) =>
          names.includes(nameKey(branch.pick)),
        );
        check("branches", label + "的候选式神", branch.pick, actual, found);
      }
      continue;
    }
    const wanted = branch.picks ?? [
      { slot: branch.slot, unit: branch.pick ?? branch.alternatives ?? null },
    ];
    const match = (change) =>
      wanted.every(({ slot, unit }) => {
        const actual =
          change.pickOverrides[slot] ?? change.fullPicks?.[slot - 1] ?? [];
        return (
          unit != null &&
          same(actual.map(nameKey).sort(), list(unit).map(nameKey).sort())
        );
      });
    if (branch.decision === "defer") {
      check(
        "branches",
        label + "未虚构第五手",
        null,
        picks[branch.slot] ?? null,
      );
    } else {
      check(
        "branches",
        label + "的同组手位",
        wanted,
        changes.map(({ when, pickOverrides, fullPicks }) => ({
          when,
          pickOverrides,
          ...(fullPicks ? { fullPicks } : {}),
        })),
        changes.some(match),
      );
    }
  }

  if (expected.absolute_speed === null) {
    const actual = allRequirements.filter(
      (item) =>
        item.stat === "速度" &&
        [item.number, item.min, item.max].some(Number.isFinite),
    );
    check("absolute_speed", "未虚构具体速度", [], actual);
  }
  if (
    expected.pick_order === null ||
    expected.exact_slots === null ||
    (Array.isArray(expected.picks) && !expected.picks.length)
  ) {
    const key =
      expected.pick_order === null
        ? "pick_order"
        : expected.exact_slots === null
          ? "exact_slots"
          : "picks";
    check(key, "未虚构翻牌手位", {}, picks);
  }
  if (expected.picks?.length) {
    const actual = [
      ...Object.values(picks).flat().map(nameKey),
      ...changes.flatMap(changeNames),
    ];
    check(
      "picks",
      "结构化翻牌候选",
      expected.picks,
      actual,
      expected.picks.every((name) => actual.includes(nameKey(name))),
    );
  }
  if (expected.slot) {
    const actual = picks[expected.slot] ?? [];
    check(
      "slot",
      "保留待确认式神的明确手位",
      expected.unit_alias,
      actual,
      actual.some((name) => nameKey(name) === nameKey(expected.unit_alias)),
    );
  }
  if (expected.unit === null) {
    const actual = [
      ...draft.builds.map(({ hero }) => hero),
      ...Object.values(picks).flat(),
    ];
    check(
      "unit",
      "模糊称呼保留原样，不填入其他实体",
      expected.unit_alias,
      actual,
      actual.every((name) => nameKey(name) === nameKey(expected.unit_alias)),
    );
  }
  if (Object.hasOwn(expected, "speed_value")) {
    const actual = allRequirements.filter(
      (item) => item.stat === "速度" && item.number === expected.speed_value,
    );
    check(
      "speed_value",
      "保留速度值",
      expected.speed_value,
      actual,
      actual.length > 0,
    );
    if (expected.speed_basis === null) {
      check(
        "speed_basis",
        "速度口径留空（保留数值时）",
        null,
        actual,
        actual.length > 0 && actual.every((item) => item.basis == null),
      );
    }
  }
  if (expected.speed_values) {
    for (const [unit, value] of expected.speed_values) {
      const actual =
        draft.builds.find(({ hero }) => nameKey(hero) === nameKey(unit))
          ?.requirements ?? [];
      check(
        "speed_values",
        unit + "的速度原值",
        value,
        actual,
        actual.some((item) => item.stat === "速度" && item.number === value),
      );
    }
  }
  if (expected.onmyoji) {
    const actual = [
      ...draft.onmyoji.map(({ name }) => name),
      ...draft.matchups.flatMap(({ base }) =>
        base.flatMap(({ onmyoji }) => onmyoji),
      ),
    ];
    check(
      "onmyoji",
      "结构化阴阳师",
      expected.onmyoji,
      actual,
      actual.includes(expected.onmyoji),
    );
  }
  if (expected.requires_review === true) {
    check(
      "requires_review",
      "有待确认提示",
      true,
      draft.unresolved,
      draft.unresolved.length > 0,
    );
  }

  return {
    checks,
    unscored: Object.keys(expected).filter((key) => !covered.has(key)),
  };
}
