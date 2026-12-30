<script setup lang="ts">
import { computed, shallowRef, ref } from "vue";
import GuideConfigDialog, {
  type ConfigTarget,
} from "@/components/templates/GuideConfigDialog.vue";
import type { DojoProject } from "@/types/dojo";
import type { GameLineupView, GameTarget } from "@/types/gameWorkspace";
import {
  getGameEquipment,
  saveLocalTextBuild,
  sourceTarget,
  textEquipmentCopy,
  updateCodeEquipment,
  updateSharedBuild,
  updateSharedMaster,
} from "@/utils/gameEquipment";
import { guideHeroKey } from "@/utils/guideLab/draft";
import { isAssetCatalogLoaded } from "@/configs/assetCatalog";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";
import { sameValue } from "@/utils/dojoMerge";
import {
  blankOnmyoji,
  guideEditorAssets,
  type GuideBuild,
  type GuideOnmyoji,
} from "@/utils/guideLab/draftEditor";
import {
  createTeamEntryDraft,
  entryConfigEnabled,
  type TeamEntryDraft,
} from "@/utils/teamEntryEdit";

const props = defineProps<{
  project: DojoProject;
  candidate?: boolean;
  target: GameTarget;
  view: GameLineupView;
  save: (
    previous: DojoProject,
    next: DojoProject,
    local?: GameTarget,
  ) => boolean;
}>();
const emit = defineEmits<{
  select: [target: GameTarget];
}>();
type Session = {
  previous: DojoProject;
  target: ConfigTarget;
  title: string;
  description: string;
  setup: NonNullable<ReturnType<typeof getGameEquipment>>;
  mode: "local" | "shared" | "master" | "code";
};
const setup = computed(() =>
  getGameEquipment(props.project, props.target, props.view),
);
const session = shallowRef<Session>();
const error = ref("");
const assets = computed(() => session.value && guideEditorAssets());
const takenMasters = computed(() => {
  const active = session.value;
  return new Set(
    active?.previous.guide?.draft.onmyoji.flatMap(({ name }) =>
      guideHeroKey(name) === guideHeroKey(active.setup.pick.name)
        ? []
        : [guideHeroKey(name)],
    ),
  );
});
const isMaster = computed(() => setup.value?.scope.slot === 0);
const stats = computed(() => {
  const item = setup.value;
  if (!item) return [];
  if (isMaster.value) {
    const skills = item.code
      ? item.summary
      : item.master?.skills.join(" / ") || item.summary;
    return [
      ["技能", skills],
      ["适用场景", item.master?.when],
    ].filter(([, value]) => value);
  }
  const source = item.source;
  if (source?.kind === "text") {
    const { sets, twoPiece, main246, metric, requirements, notes } =
      source.build;
    const main = main246.map((group) => group?.join("或") || "X");
    const conditions = requirements.map(
      ({ kind, value }) =>
        (kind === "soft" ? "建议" : kind === "fallback" ? "备选" : "") + value,
    );
    return [
      ["御魂", [sets, twoPiece].filter(Boolean).join(" ＋ ")],
      ["二四六号位", main.some((v) => v !== "X") ? main.join("/") : ""],
      ["计算指标", metric],
      ["属性范围", conditions.join("\n")],
      [
        "备注",
        notes
          .filter((note) => !requirements.some((r) => r.value === note))
          .join("\n"),
      ],
    ].filter(([, value]) => value);
  }
  if (!isAssetCatalogLoaded()) return [];
  const code =
    source?.kind === "code"
      ? { source: createTeamEntryDraft(source.entry).source, slot: source.slot }
      : item.ownBuild &&
        item.code && { source: item.code.draft.source, slot: item.scope.slot };
  if (!code) return [];
  const member = resolveTeamCodeFormation(code.source).members[code.slot];
  if (!member || member.yuhunDisabled) return [];
  const f = member.fields;
  return [
    [
      "御魂",
      f?.sets?.replaceAll("\n", " ＋ ") ||
        (member.yuhun[0]?.name === "散件" ? "散件" : undefined),
    ],
    ["二四六号位", f?.mainStats],
    ["计算指标", f?.metric],
    [
      "属性范围",
      [f?.speed, f?.ranges, f?.highestStat].filter(Boolean).join("\n"),
    ],
    ["额外属性", f?.bonus],
  ].filter(([, value]) => value);
});
const sourceLabel = computed(() => {
  if (isMaster.value && setup.value?.master && !setup.value.code)
    return "共用技能";
  const source = setup.value?.source;
  if (source?.kind === "text") return "文字配装表";
  if (source?.kind === "code")
    return source.entry.title + " · " + source.slot + " 号位";
  return setup.value?.ownBuild && props.view.kind !== "regular"
    ? "本手配装"
    : "";
});
const canLocateSource = computed(() => {
  const source = setup.value?.source;
  return source && sourceTarget(source).entryId !== setup.value?.scope.entryId;
});
function open(mode: Session["mode"]) {
  const current = setup.value;
  if (!current) return;
  const base = {
    previous: props.project,
    setup: current,
    mode,
  };
  if (mode === "local" && current.localText && !current.source) {
    session.value = {
      ...base,
      target: {
        kind: "build",
        original: textEquipmentCopy(current.pick.name, undefined),
      },
      title: current.pick.name + " · 新建配装",
      description: "保存后将新增配装并关联到当前候选。",
    };
  } else if (mode === "shared" && current.source) {
    const { source } = current;
    session.value = {
      ...base,
      target:
        source.kind === "text"
          ? { kind: "build", original: source.build }
          : {
              kind: "team",
              original: createTeamEntryDraft(source.entry),
              entry: source.entry,
              slot: source.slot,
              requireBuild: true,
            },
      title: current.pick.name + " · 共用配装",
      description: current.buildCount
        ? `这份配装用于 ${current.buildCount} 个翻牌候选。保存后会同步更新这些引用。`
        : "保存后将更新配置表中的这份配装。",
    };
  } else if (mode === "master" && current.scope.slot === 0 && !current.code) {
    session.value = {
      ...base,
      target: {
        kind: "master",
        original: current.master ?? {
          ...blankOnmyoji(),
          name: current.pick.name,
        },
      },
      title: current.pick.name + " · 共用技能",
      description: current.masterUses
        ? `此技能说明与 ${current.masterUses} 套使用该阴阳师的文字阵容相关。`
        : "保存后将在阴阳师技能区显示。",
    };
  } else if (mode === "code" && current.code) {
    session.value = {
      ...base,
      target: {
        kind: "team",
        original: current.code.draft,
        entry: current.code.entry,
        slot: current.scope.slot,
        candidate: current.scope.candidate,
      },
      title:
        current.pick.name +
        (current.scope.slot ? " · 本手配装" : " · 阴阳师技能"),
      description:
        current.scope.slot && current.source
          ? "启用本手配装后，此手将改用本手的配置。"
          : "修改仅应用到当前阵容和所选手位。",
    };
  }
  error.value = "";
}

function editConfiguration() {
  const item = setup.value;
  if (!item) return false;
  if (isMaster.value) open(item.code ? "code" : "master");
  else if (props.candidate && item.source) open("shared");
  else if (item.ownBuild && item.code) open("code");
  else if (item.source) open("shared");
  else if (item.code) open("code");
  else if (item.localText) open("local");
  return !!session.value;
}
defineExpose({ editConfiguration });

function close() {
  session.value = undefined;
  error.value = "";
}

function finish(update: (active: Session) => DojoProject) {
  const active = session.value;
  if (!active) return;
  try {
    const next = update(active);
    if (
      props.save(
        active.previous,
        next,
        active.mode === "local" ? active.setup.scope : undefined,
      )
    )
      close();
    else error.value = "保存未完成，已保留当前编辑。";
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : "保存未完成。";
  }
}

function build(value: GuideBuild) {
  finish(({ previous, setup, mode, target }) => {
    if (
      mode !== "local" &&
      target.kind === "build" &&
      sameValue(target.original, value)
    )
      return previous;
    if (mode === "local")
      return saveLocalTextBuild(previous, setup.scope, setup.pick.name, value);
    if (setup.source?.kind !== "text") throw Error("找不到这份文字配装。");
    return updateSharedBuild(previous, setup.source.id, value);
  });
}

function master(value: GuideOnmyoji) {
  finish(({ previous, setup }) =>
    updateSharedMaster(previous, setup.masterId, value),
  );
}

function team(value: TeamEntryDraft) {
  finish(({ previous, target, setup, mode }) => {
    if (target.kind !== "team") throw Error("找不到要编辑的阵容。");
    if (
      mode === "shared" &&
      setup.buildCount &&
      !entryConfigEnabled(value.source, target.slot)
    )
      throw Error("仍有翻牌候选使用此配置，请先更改它们的关联。");
    return updateCodeEquipment(previous, target.entry, target.slot, value);
  });
}
</script>

<template>
  <section
    v-if="setup"
    class="game-equipment"
    aria-label="式神配装和阴阳师技能"
  >
    <dl v-if="stats.length" class="equipment-fields">
      <div v-for="[label, value] in stats" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ value }}</dd>
      </div>
    </dl>
    <p v-else-if="setup.summary" class="equipment-summary">
      {{ setup.summary }}
    </p>
    <p v-else class="equipment-muted">
      {{ isMaster ? "暂无技能说明" : "暂无配装说明" }}
    </p>
    <div v-if="sourceLabel" class="equipment-source">
      <span>{{ candidate && setup.source ? "共用配装" : sourceLabel }}</span>
      <span v-if="setup.buildCount">{{ setup.buildCount }} 个引用</span>
      <button
        v-if="candidate && setup.source && canLocateSource"
        type="button"
        class="locate-source"
        @click="emit('select', sourceTarget(setup.source))"
      >
        定位配装
      </button>
      <span v-else-if="isMaster && !setup.code && setup.masterUses"
        >{{ setup.masterUses }} 套阵容</span
      >
    </div>
    <div class="equipment-actions">
      <el-button
        v-if="isMaster || setup.source || setup.code || setup.localText"
        size="small"
        class="flow-action"
        @click="editConfiguration"
      >
        {{ isMaster ? "技能配置" : "御魂配置" }}
      </el-button>
      <el-button
        v-if="candidate && setup.source && setup.code"
        size="small"
        class="flow-action"
        @click="open('code')"
        >本手配装</el-button
      >
      <slot />
    </div>
    <GuideConfigDialog
      v-if="session && assets"
      focused
      :target="session.target"
      :assets="assets"
      :taken-masters="takenMasters"
      :title-override="session.title"
      :description="session.description"
      :error="error"
      @close="close"
      @build="build"
      @master="master"
      @team="team"
    />
  </section>
</template>

<style scoped>
.game-equipment {
  display: grid;
  gap: 8px;
  min-inline-size: 0;
  color: var(--fc-ink, #202938);
}
p {
  margin: 0;
  overflow-wrap: anywhere;
}
.equipment-fields {
  margin: 0;
  border-top: 1px solid var(--draft-line);
}
.equipment-fields div {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  padding-block: 4px;
  gap: 10px;
  line-height: 1.5;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.equipment-fields dt {
  color: var(--draft-muted);
}
.equipment-fields dd {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.equipment-summary {
  white-space: pre-wrap;
}
.equipment-muted,
.equipment-source {
  color: var(--fc-muted, #606c7d);
  font-size: 12px;
}
.equipment-source {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.locate-source {
  margin-left: auto;
  border: none;
  color: var(--el-color-primary);
  background: none;
  padding: 3px 0;
  font: inherit;
  cursor: pointer;
}
.locate-source:hover {
  text-decoration: underline;
}
.equipment-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
.equipment-actions :deep(.el-button) {
  margin: 0;
}
</style>
