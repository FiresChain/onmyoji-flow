<script setup lang="ts">
import {
  computed,
  nextTick,
  reactive,
  ref,
  shallowRef,
  shallowReactive,
} from "vue";
import { Close, Plus, Delete } from "@element-plus/icons-vue";
import GuideEditorShell from "@/components/common/GuideEditorShell.vue";
import {
  dojoBuildChoices,
  type DojoBuildChoice,
  type GuideConfigChoice,
} from "@/utils/buildChoices";
import { useGuideDraftContent } from "@/components/composables/useGuideDraftContent";
import GuideConfigDialog, { type ConfigTarget } from "./GuideConfigDialog.vue";
import GuideSourceReview from "@/components/guideLab/GuideSourceReview.vue";
import { guideHeroKey, type GuideDraft } from "@/utils/guideLab/draft";
import {
  blankMatchup,
  type GuideBuild,
  type GuideOnmyoji,
  guideEditorAssets,
  unlinkGuideBuild,
  type GuideDraftItem,
} from "@/utils/guideLab/draftEditor";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import GuideDraftMatchup from "@/components/guideLab/GuideDraftMatchup.vue";
import { dojoMatchup, editCandidate } from "@/utils/dojoMatchup";
import {
  configBlocks,
  guideBuildGroup,
  orderedGuideItems,
} from "@/utils/guideOrder";
import LineupEquipment from "./LineupEquipment.vue";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import {
  applyTeamEntryDraft,
  type TeamEntryDraft,
  createTeamEntryDraft,
  newDojoEntry,
  teamEntryDraftChanged,
  teamEntryDraftError,
  teamEntrySourceChanged,
} from "@/utils/teamEntryEdit";
import { hasLinkedBuild } from "@/utils/linkedTeams";

const props = defineProps<{
  project: DojoProject;
  focusEntryId?: string;
  focusItem?: GuideDraftItem;
  original?: string;
  inputDraft?: GuideDraft;
  preview?: boolean;
  appendAvailable?: boolean;
  error?: string;
}>();
const emit = defineEmits<{
  close: [];
  apply: [project: DojoProject];
  applyDraft: [draft: GuideDraft];
  appendDraft: [draft: GuideDraft];
}>();
const shell = ref<InstanceType<typeof GuideEditorShell>>();
const assets = guideEditorAssets();
const catalogMember = (asset: { id: string }) =>
  Number.isSafeInteger(Number(asset.id)) && Number(asset.id) > 0;
const heroes = assets.heroes.filter(catalogMember);
const masters = assets.masters.filter(catalogMember);
const source: GuideDraft = props.inputDraft ??
  props.project.guide?.draft ?? {
    title: props.project.title,
    matchups: [],
    builds: [],
    onmyoji: [],
    unresolved: [],
  };
const text = useGuideDraftContent(
  source,
  assets,
  props.project.guide,
  !props.preview,
);
const local = text.local;
const focusEntry = props.project.entries.find(
  (entry) => entry.id === props.focusEntryId,
);
const startOnConfig = focusEntry
  ? focusEntry.role === "config"
  : props.focusItem
    ? props.focusItem.kind !== "matchup"
    : !local.value.matchups.length &&
      props.project.entries.every((entry) => entry.role === "config") &&
      !!(
        props.project.entries.length ||
        local.value.builds.length ||
        local.value.onmyoji.length
      );
const tab = ref<"matchups" | "config">(startOnConfig ? "config" : "matchups");
// Each team owns a separate working copy. Keep the original source object for QR reuse.
function rowFor(entry: DojoEntry, added = false) {
  const draft = reactive(createTeamEntryDraft(entry));
  const changed = computed(() => added || teamEntryDraftChanged(entry, draft));
  const invalid = computed(() => {
    if (!changed.value) return "";
    if (entry.role === "config" && !hasLinkedBuild(draft.source))
      return "请为至少一位式神启用御魂配置。";
    if (
      (added || entry.role === "battle") &&
      !draft.source.formation.members.some(
        (m) => m.kind === "shikigami" && m.occupied,
      )
    )
      return "请至少选择一位式神。";
    return teamEntryDraftError(entry, draft);
  });
  return {
    entry,
    draft,
    changed,
    invalid,
    group: entry.matchupId ?? entry.id,
  };
}
type Row = ReturnType<typeof rowFor>;
const battleEntries = orderedGuideItems(
  props.project,
  "battle",
  props.project.entries.filter((entry) => entry.role === "battle"),
  (entry) => entry.id,
).values();
const rows = shallowReactive(
  props.project.entries.map((entry) =>
    rowFor(
      entry.role === "battle" ? (battleEntries.next().value ?? entry) : entry,
    ),
  ),
);
const codeBuilds = computed(() =>
  dojoBuildChoices(
    rows
      .filter((row) => row.entry.role === "config")
      .map(({ entry, draft }) => ({
        id: entry.id,
        role: entry.role,
        source: draft.source,
        title: draft.title,
      })),
  ),
);
const buildChoices = computed(() =>
  orderedGuideItems(
    props.project,
    "config",
    [...codeBuilds.value, ...text.buildChoices.value],
    (choice) =>
      "build" in choice ? text.key(choice.build) : choice.ref.entryId,
  ),
);
const builds = computed<DojoBuildChoice[]>(() =>
  buildChoices.value.flatMap((choice) => {
    if (!("build" in choice)) return [choice];
    if (!Number.isSafeInteger(choice.heroId) || choice.heroId <= 0) return [];
    const ref = { entryId: "text-" + choice.key, slot: 1 };
    return [{ ...choice, ref, key: ref.entryId + ":1" }];
  }),
);
const textBuilds = computed(() =>
  buildChoices.value.map((choice) =>
    "build" in choice ? choice : { ...choice, key: "code:" + choice.key },
  ),
);
const focused = props.focusItem;
const initialMatch =
  focused?.kind === "matchup" && local.value.matchups[focused.index];
const initialTextConfig =
  focused?.kind === "build"
    ? text.configRows.value[focused.index]
    : focused?.kind === "onmyoji"
      ? text.configRows.value[local.value.builds.length + focused.index]
      : undefined;
const selectedMatch = ref(
  focusEntry?.role === "battle"
    ? "team:" + (focusEntry.matchupId ?? focusEntry.id)
    : initialMatch
      ? "matchup:" + text.key(initialMatch)
      : "",
);
const validation = ref("");
const alert = ref<HTMLElement>();
const groups = computed(() => {
  const indexed = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.entry.role !== "battle") continue;
    const group = indexed.get(row.group) ?? [];
    group.push(row);
    indexed.set(row.group, group);
  }
  return Array.from(indexed, ([id, items]) => ({ id, items }));
});
const matchups = computed(() =>
  orderedGuideItems(
    props.project,
    "battle",
    [
      ...groups.value.map((group) => ({
        key: "team:" + group.id,
        rows: group.items,
        matchup: dojoMatchup(
          group.items.map(({ draft }) => draft),
          heroes,
          masters,
        ),
      })),
      ...local.value.matchups.map((matchup) => ({
        key: "matchup:" + text.key(matchup),
        matchup,
        rows: undefined,
      })),
    ],
    ({ rows, matchup }) =>
      rows?.find(({ entry }) => props.project.entries.includes(entry))?.entry
        .id ?? text.key(matchup),
  ),
);
const current = computed(
  () =>
    matchups.value.find((match) => match.key === selectedMatch.value) ??
    matchups.value[0],
);
const codeConfigs = computed(() => {
  const items: (GuideConfigChoice & { row: Row; slot: number })[] = [];
  for (const row of rows) {
    const { entry, draft } = row;
    if (entry.role !== "config") continue;
    const group = {
      id: "team:" + entry.id,
      title: draft.title.trim() || entry.title,
      imported: !entry.edited || !!entry.fingerprint || !!entry.qrModules,
      edited: entry.edited,
    };
    const slots = draft.source.formation.members.filter(
      (m) => m.index && m.occupied,
    );
    // An empty imported configuration must remain reachable to fill its first slot.
    if (!slots.length)
      items.push({
        row,
        group,
        key: entry.id + ":1",
        slot: 1,
        empty: true,
        name: "选择式神",
        summary: "",
      });
    for (const { index: slot, id } of slots) {
      const asset = heroes.find((item) => Number(item.id) === id);
      const configured = codeBuilds.value.find(
        (b) => b.ref.entryId === entry.id && b.ref.slot === slot,
      );
      items.push({
        row,
        slot,
        group,
        key: entry.id + ":" + slot,
        name: asset?.name || (id ? "#" + id : "选择式神"),
        avatar: asset?.avatar,
        rarity: asset?.library === "shikigami" ? asset.rarity : undefined,
        suitAvatar: configured?.suitAvatar,
        summary: configured?.summary ?? "",
      });
    }
  }
  return items;
});
const textConfigRows = computed(() =>
  text.configRows.value.filter((item) => "build" in item),
);
const orderedConfigs = computed(() =>
  orderedGuideItems(
    props.project,
    "config",
    [...codeConfigs.value, ...textConfigRows.value],
    configId,
  ),
);
function configId(
  item: (typeof codeConfigs.value | typeof textConfigRows.value)[number],
) {
  return "row" in item ? item.row.entry.id : text.key(item.build);
}
const configOrder = computed(() => {
  const config = new Set(orderedConfigs.value.map(configId));
  const starts = props.project.order?.starts;
  const blocks = starts?.length ? configBlocks(props.project) : [];
  return {
    config: [...config],
    starts: starts?.flatMap((id) => {
      if (config.has(id)) return [id];
      const next = blocks
        .find(([first]) => first === id)
        ?.find((id) => config.has(id));
      return next ? [next] : [];
    }),
  };
});
const configRows = computed(() => {
  const ordered = {
    ...props.project,
    order: { battle: props.project.order?.battle ?? [], ...configOrder.value },
  };
  return [
    ...orderedConfigs.value.map((item) =>
      "row" in item
        ? item
        : {
            ...item,
            group: guideBuildGroup(
              ordered,
              configId(item),
              local.value.builds.indexOf(item.build),
            ),
          },
    ),
    ...text.configRows.value.filter((item) => !("build" in item)),
  ];
});
const initialCodeConfig =
  focusEntry?.role === "config"
    ? codeConfigs.value.find((item) => item.row.entry.id === focusEntry.id)
    : undefined;
const initialConfig = configRows.value.find(
  (item) => item.key === initialTextConfig?.key,
);
const selectedConfig = ref(initialCodeConfig?.key ?? initialConfig?.key ?? "");
const activeConfig = computed(
  () =>
    configRows.value.find((item) => item.key === selectedConfig.value) ??
    configRows.value[0],
);
const editor = shallowRef<ConfigTarget>();
const takenMasters = computed(() => {
  const original =
    editor.value?.kind === "master" ? editor.value.original : undefined;
  return new Set(
    local.value.onmyoji
      .filter((item) => item !== original)
      .map((item) => guideHeroKey(item.name)),
  );
});
const canAddMaster = computed(
  () =>
    local.value.onmyoji.length < 20 &&
    assets.masters.some(
      (item) => !takenMasters.value.has(guideHeroKey(item.name)),
    ),
);
const selectedExcerpt = computed(() => {
  if (!props.original || (editor.value && !editor.value.original)) return "";
  if (tab.value === "matchups" && !current.value?.rows)
    return text.excerpt(props.original, current.value?.matchup);
  const config = activeConfig.value;
  return tab.value === "config" && config && !("row" in config)
    ? text.excerpt(
        props.original,
        "build" in config ? config.build : config.onmyoji,
      )
    : "";
});
function showGroup(key: string) {
  selectedMatch.value = key;
  tab.value = "matchups";
  shell.value?.resetScroll();
}
function showConfig(key: string) {
  selectedConfig.value = key;
  tab.value = "config";
}
function editConfig(key: string) {
  const item = configRows.value.find((config) => config.key === key);
  if (!item) return;
  showConfig(key);
  if ("row" in item)
    editor.value = {
      kind: "team",
      original: item.row.draft,
      entry: item.row.entry,
      slot: item.slot,
    };
  else if ("build" in item)
    editor.value = { kind: "build", original: item.build };
  else editor.value = { kind: "master", original: item.onmyoji };
}
function newGroup() {
  local.value.matchups.push(blankMatchup());
  showGroup(
    "matchup:" +
      text.key(local.value.matchups[local.value.matchups.length - 1]),
  );
}
function applyBuild(draft: GuideBuild) {
  const target = editor.value;
  if (target?.kind !== "build") return;
  let build = target.original;
  if (build) {
    if (guideHeroKey(build.hero) !== guideHeroKey(draft.hero)) {
      if (build.buildId) unlinkGuideBuild(local.value, build.buildId);
      if (build.buildId || codeBuildIds().has(text.key(build)))
        draft.buildId = crypto.randomUUID();
    }
    Object.assign(build, draft);
  } else {
    local.value.builds.push(draft);
    build = local.value.builds[local.value.builds.length - 1];
  }
  editor.value = undefined;
  showConfig("build:" + text.key(build));
  void nextTick(() => shell.value?.revealSelection());
}
function applyMaster(draft: GuideOnmyoji) {
  const target = editor.value;
  if (target?.kind !== "master") return;
  let master = target.original;
  if (master) Object.assign(master, draft);
  else {
    local.value.onmyoji.push(draft);
    master = local.value.onmyoji[local.value.onmyoji.length - 1];
  }
  editor.value = undefined;
  showConfig("onmyoji:" + text.key(master));
  void nextTick(() => shell.value?.revealSelection());
}
function applyTeamConfig(draft: TeamEntryDraft) {
  const target = editor.value;
  if (target?.kind !== "team") return;
  Object.assign(target.original, draft);
  editor.value = undefined;
}
function removeMatchup() {
  const match = current.value;
  if (!match) return;
  if (match.rows) discard(match.rows);
  else
    local.value.matchups.splice(local.value.matchups.indexOf(match.matchup), 1);
  shell.value?.resetScroll();
}
function removeConfig() {
  const target = editor.value;
  if (!target?.original || target.kind === "team") return;
  if (target.kind === "build") {
    if (target.original.buildId)
      unlinkGuideBuild(local.value, target.original.buildId);
    local.value.builds.splice(local.value.builds.indexOf(target.original), 1);
  } else {
    local.value.onmyoji.splice(local.value.onmyoji.indexOf(target.original), 1);
  }
  editor.value = undefined;
}
function insertLineup(copyIndex?: number) {
  const match = current.value;
  if (!match?.rows || !match.rows.length) return;
  const group = { id: match.rows[0].group, items: match.rows };
  const copy = copyIndex === undefined ? undefined : group.items[copyIndex];
  const previous = copy ?? group.items[group.items.length - 1];
  const title = "阵容 " + (group.items.length + 1);
  const entry = newDojoEntry("battle", title);
  entry.matchupId = group.id;
  entry.scene = group.items[0].draft.scene;
  entry.operation = group.items[0].draft.operation;
  if (copy) {
    const replica = applyTeamEntryDraft(copy.entry, copy.draft);
    entry.source = replica.source;
    entry.buildRefs = replica.buildRefs;
    entry.alternatives = replica.alternatives;
    entry.speed = replica.speed;
  }
  rows.splice(rows.indexOf(previous) + 1, 0, rowFor(entry, true));
}
function discard(items: Row[]) {
  for (const item of items) {
    const index = rows.indexOf(item);
    if (index >= 0) rows.splice(index, 1);
  }
  shell.value?.resetScroll();
}
const invalid = computed(() => rows.find((row) => row.invalid.value));
const changed = computed(
  () =>
    rows.some((row) => row.changed.value) ||
    rows.length !== props.project.entries.length ||
    text.changed.value,
);
const hiddenQr = computed(
  () =>
    rows.filter(
      (row) =>
        !row.entry.edited &&
        row.changed.value &&
        teamEntrySourceChanged(row.entry, row.draft),
    ).length,
);
function select(row: Row) {
  if (row.entry.role === "battle") showGroup("team:" + row.group);
  else showConfig(codeConfigs.value.find((c) => c.row === row)?.key ?? "");
}
function saveRow(row: Row) {
  const entry = row.changed.value
    ? applyTeamEntryDraft(row.entry, row.draft)
    : row.entry;
  if (entry.role !== "battle") return entry;
  if (
    groups.value.some(
      (group) => group.id === row.group && group.items.length > 1,
    )
  )
    return { ...entry, matchupId: row.group };
  return entry;
}
function codeBuildIds() {
  const ids = new Set<string>();
  for (const { draft } of rows) {
    const refs = [
      ...Object.values(draft.buildRefs ?? {}),
      ...Object.values(draft.alternatives ?? {}).flatMap((picks) =>
        picks.map(({ buildRef }) => buildRef),
      ),
    ];
    for (const ref of refs) {
      if (ref?.entryId.startsWith("text-")) ids.add(ref.entryId.slice(5));
    }
  }
  return ids;
}
function validateDraft(standalone: boolean) {
  return text.validated(codeBuildIds(), standalone);
}
function showValidation(cause: unknown) {
  validation.value =
    cause instanceof Error ? cause.message : "请检查攻略内容。";
  nextTick(() => alert.value?.focus());
}
function apply(append = false) {
  if (invalid.value) return select(invalid.value);
  if (!canSave.value) return;
  validation.value = "";
  try {
    if (props.inputDraft) {
      const draft = validateDraft(true);
      if (append) emit("appendDraft", draft);
      else emit("applyDraft", draft);
      return;
    }
    const guide = text.hasEntries.value
      ? createGuideProject(
          validateDraft(false),
          props.project.theme,
          props.project.guide,
          {
            matchups: local.value.matchups.map(text.key),
            builds: local.value.builds.map(text.key),
          },
        )
      : undefined;
    emit("apply", {
      ...props.project,
      entries: rows.map(saveRow),
      guide,
      order: {
        battle: matchups.value.flatMap(({ matchup, rows }) =>
          rows ? rows.map(({ entry }) => entry.id) : [text.key(matchup)],
        ),
        ...configOrder.value,
      },
    });
  } catch (cause) {
    showValidation(cause);
  }
}
function exportDraft() {
  validation.value = "";
  try {
    const next = validateDraft(true);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(next, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "攻略草稿.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (cause) {
    showValidation(cause);
  }
}
const canSave = computed(
  () => !invalid.value && (!!props.inputDraft || changed.value),
);
</script>

<template>
  <GuideEditorShell
    ref="shell"
    v-model:tab="tab"
    :configs="configRows"
    :initial-source="(initialCodeConfig ?? initialConfig)?.group.id"
    :active-config="activeConfig?.key"
    :title="preview ? '攻略草稿' : '编辑攻略'"
    @select-config="showConfig"
    @edit-config="editConfig"
    @close="emit('close')"
  >
    <template v-if="original?.trim()" #reference>
      <GuideSourceReview
        :key="tab === 'matchups' ? current?.key : activeConfig?.key"
        :original="original"
        :excerpt="selectedExcerpt"
      />
    </template>
    <template #sidebar>
      <div class="sidebar-group" v-if="tab === 'matchups'">
        <div class="sidebar-heading">
          <h3>对局</h3>
          <button
            :disabled="local.matchups.length >= 40"
            class="draft-button icon-only"
            type="button"
            aria-label="新增对局"
            title="新增对局"
            @click="newGroup"
          >
            <Plus />
          </button>
        </div>
        <div v-if="matchups.length" class="sidebar-items">
          <button
            v-for="(match, i) in matchups"
            :key="match.key"
            type="button"
            :aria-current="match.key === current?.key ? 'true' : undefined"
            @click="showGroup(match.key)"
          >
            {{
              match.matchup.condition ||
              (match.rows?.length === 1 && match.rows[0].draft.title) ||
              "对局 " + (i + 1)
            }}
          </button>
        </div>
        <p v-else class="sidebar-empty">暂无对局</p>
      </div>
    </template>
    <template #overlay>
      <GuideConfigDialog
        v-if="editor"
        :target="editor"
        :taken-masters="takenMasters"
        :assets="assets"
        @close="editor = undefined"
        @build="applyBuild"
        @master="applyMaster"
        @team="applyTeamConfig"
        @remove="removeConfig"
      />
    </template>
    <template #config-actions>
      <button
        class="draft-button"
        type="button"
        aria-label="添加式神"
        :disabled="local.builds.length >= 100"
        @click="editor = { kind: 'build' }"
      >
        <Plus />添加式神
      </button>
      <button
        class="draft-button"
        type="button"
        aria-label="新增阴阳师技能"
        :disabled="!canAddMaster"
        @click="editor = { kind: 'master' }"
      >
        <Plus />阴阳师技能
      </button>
    </template>

    <template v-if="tab === 'matchups'">
      <template v-if="current">
        <header class="content-heading">
          <label class="matchup-condition">
            <strong>适用条件</strong>
            <input
              v-model="current.matchup.condition"
              placeholder="例如 对方是速攻阵容"
              maxlength="1000"
            />
          </label>
          <button
            type="button"
            class="draft-button draft-danger"
            @click="removeMatchup"
          >
            <Delete />删除对局
          </button>
        </header>
        <GuideDraftMatchup
          :key="current.key"
          :model-value="current.matchup"
          :catalog-only="!!current.rows"
          :initial-lineup="
            current.rows?.findIndex((row) => row.entry.id === focusEntryId)
          "
          :heroes="current.rows ? heroes : assets.heroes"
          :masters="current.rows ? masters : assets.masters"
          :builds="current.rows ? builds : textBuilds"
          @insert="insertLineup"
          @remove="(index) => current?.rows && discard([current.rows[index]])"
          @pick="
            (index, slot, change) =>
              current?.rows &&
              editCandidate(current.rows[index].draft, slot, change)
          "
        >
          <template v-if="current.rows" #lineup-details="{ index }">
            <LineupEquipment
              v-if="current.rows?.[index]"
              :key="current.rows[index].entry.id"
              :draft="current.rows[index].draft"
              :builds="builds"
              :masters="current.matchup.base[index].onmyoji"
            />
          </template>
        </GuideDraftMatchup>
      </template>
      <p v-else class="draft-empty draft-empty-panel">
        新增对局后即可编排翻牌。
      </p>
    </template>
    <p v-else-if="!configRows.length" class="draft-empty draft-empty-panel">
      添加式神或阴阳师技能后即可编辑。
    </p>
    <details
      v-if="tab === 'matchups' && local.unresolved.length"
      class="draft-source draft-warning"
    >
      <summary>待核对事项（{{ local.unresolved.length }}）</summary>
      <div
        v-for="(_, index) in local.unresolved"
        :key="index"
        class="review-row"
      >
        <textarea
          v-model="local.unresolved[index]"
          :aria-label="'待核对事项 ' + (index + 1)"
          rows="2"
          maxlength="1000"
        />
        <button
          type="button"
          class="draft-button draft-danger"
          :aria-label="'移除待核对事项 ' + (index + 1)"
          @click="local.unresolved.splice(index, 1)"
        >
          <Close />
        </button>
      </div>
    </details>

    <template #footer>
      <button
        v-if="invalid"
        type="button"
        class="draft-error jump"
        @click="select(invalid)"
      >
        {{ invalid.draft.title || invalid.entry.title }} ·
        {{ invalid.invalid.value }}
      </button>
      <p
        v-else-if="validation || error"
        ref="alert"
        tabindex="-1"
        role="alert"
        class="draft-error"
      >
        {{ validation || error }}
      </p>
      <p v-else-if="hiddenQr" role="status" class="qr-info">
        保存后将隐藏 {{ hiddenQr }} 个已修改阵容的原码二维码。
      </p>
      <div class="footer-actions">
        <button
          v-if="inputDraft || text.hasEntries.value"
          type="button"
          class="draft-button"
          @click="exportDraft"
        >
          导出草稿
        </button>
        <button type="button" class="draft-button" @click="emit('close')">
          取消
        </button>
        <button
          v-if="preview && appendAvailable"
          type="button"
          class="draft-button"
          @click="apply(true)"
        >
          追加到当前攻略
        </button>
        <button
          type="button"
          class="draft-button primary"
          :disabled="!canSave"
          @click="apply()"
        >
          {{
            preview
              ? appendAvailable
                ? "新建 PVP 画布"
                : "确认导入"
              : "保存并同步"
          }}
        </button>
      </div>
    </template>
  </GuideEditorShell>
</template>

<style scoped>
.matchup-condition {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.matchup-condition strong {
  white-space: nowrap;
}

.content-heading h3 {
  overflow-wrap: anywhere;
}
.content-heading button {
  flex: none;
}
.qr-info {
  color: var(--draft-muted);
  font-size: 13px;
  margin: 0;
}
.draft-source {
  color: var(--draft-muted);
  border: 1px solid var(--draft-line);
  border-radius: 8px;
  background: var(--draft-bg);
}
.draft-source summary {
  padding: 9px 12px;
  cursor: pointer;
  font-weight: 600;
}
details.draft-warning {
  padding: 0;
}
.review-row {
  display: flex;
  align-items: start;
  gap: 8px;
  padding: 0 12px 10px;
}
.jump {
  background: none;
  border: 0;
  padding: 0;
  text-align: left;
  cursor: pointer;
  font: inherit;
  overflow-wrap: anywhere;
}
</style>
