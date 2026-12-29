<script setup lang="ts">
import { computed, ref, watch } from "vue";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import {
  getAssetDataSource,
  type DisplayAssetRecord,
} from "@/configs/assetCatalog";
import { editCandidate } from "@/utils/dojoMatchup";
import type { DojoBuildChoice } from "@/utils/buildChoices";
import type { DojoEntry } from "@/types/dojo";
import { resolveAssetUrl } from "@/utils/assetUrl";
import {
  replaceTeamEntryMember,
  setTeamBuildRef,
  setTeamEntryConfig,
  entryConfigEnabled,
  type TeamEntryDraft,
} from "@/utils/teamEntryEdit";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";
import TeamEntryAssetList from "./TeamEntryAssetList.vue";
import TeamEntryConfig from "./TeamEntryConfig.vue";
import TeamSlotStrip from "./TeamSlotStrip.vue";

const props = defineProps<{
  draft: TeamEntryDraft;
  role: DojoEntry["role"];
  dojo?: boolean;
  builds?: DojoBuildChoice[];
  initialSlot?: number | null;
  hideMetadata?: boolean;
  fixedSlot?: boolean;
  masterIndex?: number;
}>();
const emit = defineEmits<{ select: [slot: number | null] }>();
const selection = ref<number | null>(
  props.initialSlot !== undefined
    ? props.initialSlot
    : (props.draft.source.formation.members.find(
        ({ kind, occupied }) => kind === "shikigami" && occupied,
      )?.index ?? 1),
);
const data = computed(() => ({
  ...resolveTeamCodeFormation(props.draft.source),
  teamCode: "",
}));
const active = computed(() =>
  selection.value === null
    ? undefined
    : props.draft.source.formation.members[selection.value],
);
const selectedAsset = computed(() =>
  selection.value === null
    ? undefined
    : data.value.members[selection.value]?.main,
);
const slotName = computed(() =>
  selection.value === null
    ? "整队"
    : selection.value === 0
      ? "阴阳师"
      : `${selection.value}号位`,
);
const memberPickerOpen = ref(false);
const memberLibrary = computed(() =>
  selection.value === 0 ? "onmyoji" : "shikigami",
);
const memberAction = computed(
  () =>
    `${active.value?.occupied ? "更换" : "选择"}${selection.value === 0 ? "阴阳师" : "式神"}`,
);
watch(selection, (slot) => {
  memberPickerOpen.value = false;
  emit("select", slot);
});

const shikigami = getAssetDataSource("shikigami", "zh").filter(
  (item) =>
    item.library === "shikigami" &&
    Number.isSafeInteger(Number(item.id)) &&
    Number(item.id) > 0,
);
const onmyoji = getAssetDataSource("onmyoji", "zh").filter(
  (item) =>
    item.library === "onmyoji" &&
    Number.isSafeInteger(Number(item.id)) &&
    Number(item.id) > 0,
);
const onmyojiSkills = getAssetDataSource("onmyojiSkill", "zh").filter(
  (item) => item.library === "onmyojiSkill",
);
const memberOptions = computed(() => {
  const items = memberLibrary.value === "onmyoji" ? onmyoji : shikigami;
  const others = props.draft.alternatives?.[selection.value ?? -1];
  return others
    ? items.filter(
        (item) => !others.some((other) => other.id === Number(item.id)),
      )
    : items;
});

const alternativeMaster = computed(() =>
  selection.value === 0 && props.masterIndex
    ? props.draft.alternatives?.[0]?.[props.masterIndex - 1]
    : undefined,
);
const skillOwner = computed(() => alternativeMaster.value ?? active.value);
const selectableBuilds = computed(() => {
  const slot = selection.value;
  if (!slot || !props.dojo || props.role !== "battle") return;
  const others = props.draft.alternatives?.[slot];
  return props.builds?.filter(
    (b) =>
      !others?.some(
        (alt) =>
          alt.buildRef?.entryId === b.ref.entryId &&
          alt.buildRef?.slot === b.ref.slot,
      ),
  );
});
const fullSkillId = (id: number) =>
  id < 100 ? Number(skillOwner.value?.id) * 100 + id : id;
const skillAssetId = (item: DisplayAssetRecord) =>
  item.library === "onmyojiSkill" ? fullSkillId(Number(item.skillId)) : NaN;
const skillOptions = computed(() =>
  selection.value === 0
    ? onmyojiSkills.filter((item) => {
        const id = skillAssetId(item);
        return (
          Number(item.onmyojiId) === skillOwner.value?.id &&
          Number(item.skillId) > 0 &&
          Number.isSafeInteger(id)
        );
      })
    : [],
);
const skills = computed(() => skillOwner.value?.skills ?? []);
const skillValues = computed(() =>
  skills.value.map(({ id }) => fullSkillId(id)),
);
const skillName = (id: number) =>
  skillOptions.value.find((item) => skillAssetId(item) === fullSkillId(id))
    ?.name ?? `技能 #${fullSkillId(id)}`;
const avatarUrl = (path?: string) =>
  path ? (resolveAssetUrl(path) as string) : "";

const battle = computed(() => props.dojo && props.role === "battle");
function selectedBuild(slot: number) {
  if (!battle.value) return;
  const ref = props.draft.buildRefs?.[slot];
  if (!ref) return;
  return props.builds?.find(
    (b) =>
      b.ref.entryId === ref.entryId &&
      b.ref.slot === ref.slot &&
      b.heroId === props.draft.source.formation.members[slot]?.id,
  );
}
const linked = computed(() =>
  selection.value === null ? undefined : selectedBuild(selection.value),
);
const hasLink = computed(
  () =>
    battle.value &&
    selection.value &&
    !!props.draft.buildRefs?.[selection.value],
);
const buildLabels = computed(() => {
  const labels: Record<number, string> = {};
  if (battle.value)
    for (const member of props.draft.source.formation.members) {
      if (member.kind !== "shikigami" || !member.occupied) continue;
      const slot = member.index;
      if (props.draft.buildRefs?.[slot]) {
        const build = selectedBuild(slot);
        labels[slot] = build ? build.summary || "已关联" : "配置已失效";
      } else if (!entryConfigEnabled(props.draft.source, slot)) {
        const matches =
          props.builds?.filter((item) => item.heroId === member.id) ?? [];
        if (matches.length > 1) labels[slot] = "多套配置";
        else if (matches.length === 1)
          labels[slot] = matches[0].summary || "已匹配";
      }
    }
  return labels;
});
function chooseBuild(key: string) {
  const slot = selection.value;
  const choice = props.builds?.find((build) => build.key === key);
  if (!battle.value || !slot || !choice) return;
  replaceTeamEntryMember(props.draft.source, slot, choice.heroId);
  if (entryConfigEnabled(props.draft.source, slot))
    setTeamEntryConfig(props.draft.source, slot, false);
  setTeamBuildRef(props.draft, slot, choice.ref);
}
function chooseMember(item: DisplayAssetRecord) {
  if (selection.value === null || item.library !== memberLibrary.value) return;
  setTeamBuildRef(props.draft, selection.value);
  replaceTeamEntryMember(
    props.draft.source,
    selection.value,
    Number(item.id),
    props.role === "config",
  );
}

function clearMember() {
  if (selection.value === null) return;
  if (props.draft.alternatives?.[selection.value]?.length)
    return editCandidate(props.draft, selection.value, {
      index: 0,
      value: null,
    });
  setTeamBuildRef(props.draft, selection.value);
  replaceTeamEntryMember(props.draft.source, selection.value, null);
}

function chooseSkills(ids: number[]) {
  if (!skillOwner.value) return;
  skillOwner.value.skills = [...new Set(ids)].map(
    (id) =>
      skills.value.find((skill) => fullSkillId(skill.id) === id) ?? {
        id,
        level: 0,
      },
  );
}
</script>

<template>
  <div class="entry-editor-content">
    <TeamSlotStrip
      v-if="!fixedSlot"
      v-model="selection"
      :hide-team="hideMetadata"
      :data="data"
      :build-labels="buildLabels"
    />
    <section v-if="selection === null" class="entry-metadata">
      <label class="entry-field">
        <span>阵容标题</span>
        <el-input v-model="draft.title" aria-label="阵容标题" />
      </label>
      <label v-if="!dojo" class="entry-field">
        <span>阵容说明</span>
        <el-input
          :model-value="
            draft.operation ?? draft.source.formation.teamDescription
          "
          @update:model-value="
            draft.operation === undefined
              ? (draft.source.formation.teamDescription = $event)
              : (draft.operation = $event)
          "
          aria-label="阵容说明"
          type="textarea"
          :rows="4"
        />
      </label>
    </section>
    <section v-else-if="active" class="entry-member">
      <div
        v-if="!alternativeMaster && !(fixedSlot && selection === 0)"
        class="entry-member-row"
      >
        <button
          type="button"
          class="entry-portrait"
          :aria-label="`${slotName}：${memberAction}`"
          aria-haspopup="dialog"
          @click="memberPickerOpen = true"
        >
          <span aria-hidden="true">{{ selectedAsset?.name?.[0] ?? "空" }}</span>
          <img
            v-if="selectedAsset?.avatar"
            :key="selectedAsset.avatar"
            :src="avatarUrl(selectedAsset.avatar)"
            alt=""
            @error="($event.currentTarget as HTMLImageElement).hidden = true"
          />
        </button>
        <div class="entry-member-name">
          <span>{{ slotName }}</span>
          <strong>{{ selectedAsset?.name || "空位" }}</strong>
        </div>
        <el-button
          class="flow-action"
          aria-haspopup="dialog"
          @click="memberPickerOpen = true"
          >{{ memberAction }}</el-button
        >
        <el-button
          v-if="selection > 0 && active.occupied && !fixedSlot"
          text
          @click="clearMember"
          >清空槽位</el-button
        >
      </div>
      <FormationAssetPicker
        v-if="memberPickerOpen"
        :library="memberLibrary"
        :items="memberOptions"
        :builds="selectableBuilds"
        :current-build="linked?.key"
        @select-build="chooseBuild"
        :current="selectedAsset?.name ? { name: selectedAsset.name } : null"
        @select="chooseMember"
        @close="memberPickerOpen = false"
      />
      <div v-if="selection === 0 && active.occupied" class="entry-skills">
        <TeamEntryAssetList
          :model-value="skillValues"
          library="onmyojiSkill"
          :items="skillOptions"
          :get-id="skillAssetId"
          label="阴阳师技能"
          action="添加技能"
          @update:model-value="chooseSkills"
        />
        <div v-if="skills.length" class="skill-levels">
          <label v-for="skill in skills" :key="skill.id" class="entry-field">
            <span>{{ skillName(skill.id) }}等级</span>
            <el-input-number
              :model-value="skill.level || undefined"
              :min="1"
              :precision="0"
              :controls="false"
              :aria-label="`${skillName(skill.id)}等级`"
              placeholder="未设置"
              @update:model-value="skill.level = $event ?? 0"
            />
          </label>
        </div>
      </div>
      <div v-else-if="hasLink" class="linked-build">
        <strong v-if="linked">{{ linked.summary || "已关联配装" }}</strong>
        <span v-else role="alert">原配置已失效，请重新选择。</span>
        <el-button size="small" @click="setTeamBuildRef(draft, selection)"
          >解除关联</el-button
        >
      </div>
      <TeamEntryConfig
        v-else-if="active.occupied && selection > 0"
        :key="selection"
        :source="draft.source"
        :slot="selection"
      />
    </section>
  </div>
</template>

<style scoped>
.entry-editor-content {
  display: grid;
  gap: 14px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
}
.entry-metadata,
.entry-member,
.entry-skills {
  display: grid;
  gap: 12px;
}
.entry-metadata,
.entry-skills {
  max-width: 680px;
}
.skill-levels {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.linked-build {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px;
  background: var(--el-color-primary-light-9);
  border-radius: 8px;
  color: var(--el-color-primary);
  overflow-wrap: anywhere;
}
.linked-build [role="alert"] {
  color: var(--el-color-danger);
}
.entry-member-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-block: 1px solid var(--el-border-color-lighter);
}
.entry-member-name {
  display: grid;
  flex: 0 1 auto;
  min-width: 0;
  gap: 3px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.entry-member-name > span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.entry-member-name > strong {
  color: var(--el-text-color-primary);
  font-size: 14px;
}
.entry-member-row > .el-button + .el-button {
  margin-inline-start: 0;
}
.entry-field {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.entry-field > span {
  font-weight: 600;
}
.entry-field :deep(.el-input-number) {
  width: 100%;
}
.entry-portrait {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  overflow: hidden;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.entry-portrait:hover {
  box-shadow: 0 0 0 1px var(--el-color-primary);
}
.entry-portrait:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}
.entry-portrait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.entry-portrait > * {
  grid-area: 1 / 1;
}
@media (max-width: 480px) {
  .entry-member-row {
    gap: 6px;
  }
  .entry-member-row .el-button {
    padding-inline: 4px;
  }
  .entry-portrait {
    width: 32px;
    height: 32px;
  }
}
</style>
