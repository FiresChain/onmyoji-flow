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
  | { kind: "team"; original: TeamEntryDraft; entry: DojoEntry; slot: number };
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
import TeamEntryFields from "./TeamEntryFields.vue";

const props = defineProps<{
  target: ConfigTarget;
  takenMasters: Set<string>;
  assets: ReturnType<typeof guideEditorAssets>;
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
  target.kind === "master"
    ? master.value?.name
      ? "编辑阴阳师技能"
      : "添加阴阳师技能"
    : target.original
      ? "编辑御魂配置"
      : "添加式神";
const validation = computed(() => {
  if (
    master.value?.name &&
    props.takenMasters.has(guideHeroKey(master.value.name))
  )
    return "该阴阳师已有技能配置。";
  if (team.value && target.kind === "team") {
    if (!hasLinkedBuild(team.value.source))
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
    :class="{ compact: master }"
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
      <template v-if="target.kind === 'team' && team">
        <p
          v-if="
            !target.entry.edited ||
            target.entry.fingerprint ||
            target.entry.qrModules
          "
          class="code-warning"
        >
          {{ team.title }} ·
          {{
            target.entry.edited
              ? "此组已修改，原二维码已隐藏。"
              : "修改成员、御魂或技能后，保存时将隐藏本组的原二维码。"
          }}
        </p>
        <TeamEntryFields
          :draft="team"
          role="config"
          dojo
          fixed-slot
          :initial-slot="target.slot"
        />
        <details>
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
        @hero="build.hero = $event"
      />
      <GuideDraftSkills
        v-else-if="master"
        :model-value="master"
        :taken="takenMasters"
        :assets="assets"
      />
    </div>
    <footer>
      <button
        v-if="target.original && !team"
        type="button"
        class="draft-button draft-danger"
        @click="emit('remove')"
      >
        <Delete />删除配置
      </button>
      <p v-if="validation" role="alert">{{ validation }}</p>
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
.code-warning {
  border-radius: 6px;
  color: var(--draft-warning);
  background: var(--draft-warning-soft);
  padding: 8px 12px;
  margin: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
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
