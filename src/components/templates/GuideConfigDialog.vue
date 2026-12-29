<script lang="ts">
import type {
  GuideBuild,
  GuideOnmyoji,
  guideEditorAssets,
} from "@/utils/guideLab/draftEditor";
import type { TeamEntryDraft } from "@/utils/teamEntryEdit";
import type { DojoEntry } from "@/types/dojo";
export type ConfigTarget =
  | { kind: "build"; original?: GuideBuild }
  | { kind: "master"; original?: GuideOnmyoji }
  | {
      kind: "team";
      original: TeamEntryDraft;
      entry: DojoEntry;
      slot: number;
      candidate?: number;
      requireBuild?: boolean;
    };
</script>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref } from "vue";
import { Close, Delete } from "@element-plus/icons-vue";
import { blankBuild, blankOnmyoji } from "@/utils/guideLab/draftEditor";
import { teamEntryDraftError } from "@/utils/teamEntryEdit";
import { guideHeroKey } from "@/utils/guideLab/draft";
import { hasLinkedBuild } from "@/utils/linkedTeams";
import GuideDraftConfig from "@/components/guideLab/GuideDraftConfig.vue";
import GuideDraftSkills from "@/components/guideLab/GuideDraftSkills.vue";
import TeamEntryConfig from "./TeamEntryConfig.vue";
import TeamEntryFields from "./TeamEntryFields.vue";

const props = defineProps<{
  target: ConfigTarget;
  takenMasters: Set<string>;
  assets: ReturnType<typeof guideEditorAssets>;
  focused?: boolean;
  titleOverride?: string;
  description?: string;
  error?: string;
}>();
const emit = defineEmits<{
  close: [];
  remove: [];
  build: [build: GuideBuild];
  master: [master: GuideOnmyoji];
  team: [draft: TeamEntryDraft];
}>();
const dialog = ref<HTMLDialogElement>();
provide("formationDialog", dialog);
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close?.());

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const target = props.target;
const build = ref(
  target.kind === "build" ? copy(target.original ?? blankBuild()) : undefined,
);
const master = ref(
  target.kind === "master"
    ? copy(target.original ?? blankOnmyoji())
    : undefined,
);
const team = ref(target.kind === "team" ? copy(target.original) : undefined);
const title =
  props.titleOverride ??
  (target.kind === "master"
    ? master.value?.name
      ? "编辑阴阳师技能"
      : "添加阴阳师技能"
    : target.original
      ? "编辑御魂配置"
      : "添加式神");
const validation = computed(() => {
  if (
    master.value?.name &&
    props.takenMasters.has(guideHeroKey(master.value.name))
  )
    return "该阴阳师已有技能配置。";
  if (team.value && target.kind === "team") {
    if (
      (!props.focused || target.requireBuild) &&
      !hasLinkedBuild(team.value.source)
    )
      return "请为至少一位式神启用御魂配置。";
    return teamEntryDraftError(target.entry, team.value);
  }
  return "";
});
const ready = computed(
  () =>
    !validation.value &&
    !!(team.value || build.value?.hero.trim() || master.value?.name.trim()),
);
function finish() {
  if (!ready.value) return;
  if (build.value) emit("build", build.value);
  else if (master.value) emit("master", master.value);
  else if (team.value) emit("team", team.value);
}
</script>

<template>
  <dialog
    ref="dialog"
    class="config-dialog onmyoji-flow-dialog"
    :class="{ compact: master, focused }"
    :aria-label="title"
    @keydown.stop
    @cancel.prevent.stop="emit('close')"
  >
    <header>
      <h3>{{ title }}</h3>
      <button
        type="button"
        class="draft-button icon-only"
        aria-label="关闭配置编辑"
        @click="emit('close')"
      >
        <Close />
      </button>
    </header>
    <div class="config-body">
      <p v-if="description" class="scope-description">{{ description }}</p>
      <template v-if="target.kind === 'team' && team">
        <TeamEntryConfig
          v-if="focused && target.slot > 0"
          :source="team.source"
          :slot="target.slot"
        />
        <TeamEntryFields
          v-else
          :draft="team"
          role="config"
          dojo
          fixed-slot
          :initial-slot="target.slot"
          :master-index="target.candidate"
        />
        <details v-if="!focused">
          <summary>管理配置队伍</summary>
          <TeamEntryFields
            :draft="team"
            role="config"
            dojo
            hide-metadata
            :initial-slot="target.slot"
          />
        </details>
      </template>
      <GuideDraftConfig
        v-else-if="build"
        :model-value="build"
        :heroes="assets.heroes"
        :suits="assets.suits"
        :fixed-hero="focused"
        @hero="build.hero = $event"
      />
      <GuideDraftSkills
        v-else-if="master"
        :model-value="master"
        :taken="takenMasters"
        :assets="assets"
        :fixed-master="focused"
      />
    </div>
    <footer>
      <button
        v-if="!focused && target.original && !team"
        type="button"
        class="draft-button draft-danger"
        @click="emit('remove')"
      >
        <Delete />删除配置
      </button>
      <p v-if="error || validation" role="alert">{{ error || validation }}</p>
      <button
        type="button"
        class="draft-button cancel"
        aria-label="取消配置编辑"
        @click="emit('close')"
      >
        取消
      </button>
      <button
        type="button"
        class="draft-button primary"
        :disabled="!ready"
        @click="finish"
      >
        完成
      </button>
    </footer>
  </dialog>
</template>
<style scoped>
.config-dialog {
  color: var(--draft-ink);
  background: var(--draft-surface);
  border: 1px solid var(--draft-line);
  border-radius: 12px;
  box-shadow: 0 20px 60px #10172235;
  padding: 0;
  width: min(900px, calc(100vw - 28px));
  max-width: none;
  max-height: calc(100dvh - 48px);
  font: inherit;
  overflow: hidden;
}
.config-dialog[open] {
  display: flex;
  flex-direction: column;
}
.config-dialog.compact {
  width: min(540px, calc(100vw - 28px));
}
.config-dialog.focused {
  --draft-ink: var(--fc-ink, #202938);
  --draft-muted: var(--fc-muted, #606c7d);
  --draft-surface: var(--fc-surface, #fff);
  --draft-line: var(--fc-border, #dfe5ee);
  --draft-accent: var(--fc-accent, #315edb);
  --draft-selected: var(--fc-tint, #edf2ff);
  --draft-danger: var(--fc-danger, #b64444);
  --draft-warning: var(--fc-warning, #8d671f);
  --draft-warning-soft: var(--fc-warning-soft, #fff7df);
  --draft-on-accent: var(--fc-on-accent, #fff);
}
.focused .draft-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 32px;
  border: 1px solid var(--draft-line);
  border-radius: 6px;
  padding: 4px 11px;
  color: var(--draft-ink);
  background: var(--draft-surface);
  font: inherit;
  cursor: pointer;
}
.focused .draft-button:disabled {
  opacity: 0.55;
  cursor: default;
}
.focused .draft-button svg {
  inline-size: 16px;
  block-size: 16px;
}
.scope-description {
  color: var(--draft-muted);
  margin: 0;
}
.focused :deep(.draft-field) {
  display: grid;
  gap: 6px;
}
.config-dialog::backdrop {
  background: rgb(13 21 36 / 35%);
}
header,
footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  flex: none;
}
header {
  justify-content: space-between;
  border-bottom: 1px solid var(--draft-line);
}
h3 {
  margin: 0;
  font-size: 17px;
}
footer {
  border-top: 1px solid var(--draft-line);
}
.cancel {
  margin-inline-start: auto;
}
footer .draft-button.primary {
  background: var(--draft-accent);
  border-color: var(--draft-accent);
  color: var(--draft-on-accent);
  padding-inline: 18px;
}
footer .draft-button.primary:hover:enabled {
  background: color-mix(in srgb, var(--draft-accent) 86%, var(--draft-ink));
  color: var(--draft-on-accent);
}
footer p {
  margin: 0;
  color: var(--draft-danger);
  font-size: 13px;
}
.config-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 18px 20px;
}
summary {
  cursor: pointer;
  font-size: 13px;
  color: var(--draft-muted);
}
details[open] summary {
  margin-bottom: 10px;
}
@media (max-width: 700px) {
  .config-dialog {
    max-height: calc(100dvh - 16px);
    width: calc(100vw - 12px);
  }
  header,
  footer,
  .config-body {
    padding: 12px;
  }
  footer {
    flex-wrap: wrap;
  }
  footer p {
    width: 100%;
  }
}
</style>
