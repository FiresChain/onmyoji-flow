<script setup lang="ts">
import { computed, shallowRef, ref } from "vue";
import GuideConfigDialog, {
  type ConfigTarget,
} from "@/components/templates/GuideConfigDialog.vue";
import type { DojoProject } from "@/types/dojo";
import type { GameLineupView, GameTarget } from "@/types/gameWorkspace";
import {
  getGameEquipment,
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
  configuration?: boolean;
  target: GameTarget;
  view: GameLineupView;
  save: (previous: DojoProject, next: DojoProject) => boolean;
}>();
type Session = {
  previous: DojoProject;
  target: ConfigTarget;
  title: string;
  description: string;
  setup: NonNullable<ReturnType<typeof getGameEquipment>>;
  mode: "shared" | "master" | "code";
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
const regularStats = computed(() => {
  const item = setup.value;
  if (
    props.view.kind !== "regular" ||
    !item?.code ||
    !item.ownBuild ||
    !item.scope.slot ||
    !isAssetCatalogLoaded()
  )
    return [];
  const member = resolveTeamCodeFormation(item.code.draft.source).members[
    item.scope.slot
  ];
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
function open(mode: Session["mode"]) {
  const current = setup.value;
  if (!current) return;
  const base = {
    previous: props.project,
    setup: current,
    mode,
  };
  if (mode === "shared" && current.source) {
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
  else if (item.ownBuild && item.code) open("code");
  else if (item.source) open("shared");
  else if (item.code) open("code");
  return !!session.value;
}

function close() {
  session.value = undefined;
  error.value = "";
}

function finish(update: (active: Session) => DojoProject) {
  const active = session.value;
  if (!active) return;
  try {
    const next = update(active);
    if (props.save(active.previous, next)) close();
    else error.value = "保存未完成，已保留当前编辑。";
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : "保存未完成。";
  }
}

function build(value: GuideBuild) {
  finish(({ previous, setup, target }) => {
    if (target.kind === "build" && sameValue(target.original, value))
      return previous;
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
    <dl v-if="regularStats.length" class="equipment-fields">
      <div v-for="[label, value] in regularStats" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ value }}</dd>
      </div>
    </dl>
    <p v-else-if="!configuration && setup.summary" class="equipment-summary">
      {{ setup.summary }}
    </p>
    <p v-else-if="!configuration" class="equipment-muted">
      {{ isMaster ? "暂无技能说明" : "暂无配装说明" }}
    </p>
    <div v-if="sourceLabel" class="equipment-source">
      <span>{{ sourceLabel }}</span>
      <span v-if="setup.buildCount">{{ setup.buildCount }} 个引用</span>
      <span v-else-if="isMaster && !setup.code && setup.masterUses"
        >{{ setup.masterUses }} 套阵容</span
      >
    </div>
    <slot v-if="$slots.actions" name="actions" :edit="editConfiguration" />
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
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
}
</style>
