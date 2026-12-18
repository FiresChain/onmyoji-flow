<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from "vue";
import {
  ArrowDown,
  Plus,
  Top,
  Setting,
  EditPen,
  CopyDocument,
  MagicStick,
  TopRight,
} from "@element-plus/icons-vue";
import {
  analyzeGuide,
  GUIDE_LAB_MAX_TEXT_LENGTH,
} from "@/utils/guideLab/engine";
import { type GuideSettingsTarget } from "@/utils/guideLab/credentials";
import { examples } from "@/utils/guideLab/examples";
import {
  effortLabels,
  guidePrompt,
  guideSkill,
  requestGuide,
} from "@/utils/guideLab/transport";
import { parseGuideDraft, type GuideDraft } from "@/utils/guideLab/draft";
const diagnostics =
  import.meta.env.DEV &&
  new URLSearchParams(location.search).get("guideLab") === "1";
const GuideBenchmark = defineAsyncComponent(
  () => import("./GuideBenchmark.vue"),
);
import GuideResponse from "./GuideResponse.vue";
import GuideModelPicker from "./GuideModelPicker.vue";
import { useGuideModels } from "./useGuideModels";
import { useGlobalMessage } from "@/ts/useGlobalMessage";

const props = defineProps<{
  heroes: string[];
  busy: boolean;
  addGuide: (draft: GuideDraft, theme: string, original?: string) => void;
  appendGuide?: (draft: GuideDraft, original?: string) => void;
}>();
const emit = defineEmits<{ settings: [provider: GuideSettingsTarget] }>();
const { showMessage } = useGlobalMessage();
const selection = useGuideModels();
const {
  credentials,
  provider,
  providers,
  preset,
  custom,
  needsSettings,
  model,
  modelDisplay,
  effort,
  reportedEfforts,
} = selection;
const skill = ref(false);
const source = ref("");
const pasted = ref("");
const input = ref<HTMLTextAreaElement>();
const dialog = ref<HTMLDialogElement>();
const bench = ref(false);
const pane = ref<HTMLElement>();
const pending = shallowRef<AbortController>();
const inFlightText = ref("");
const error = ref("");
const text = computed({
  get: () => (skill.value ? pasted.value : source.value),
  set: (v: string) => {
    if (skill.value) pasted.value = v;
    else source.value = v;
  },
});
interface Turn {
  text: string;
  label: string;
  viaSkill: boolean;
  data?: ReturnType<typeof analyzeGuide>;
  draft: GuideDraft;
  duration: number;
  expanded: boolean;
}
const turns = ref<Turn[]>([]);
const active = ref(-1);
function pickExample(event: Event) {
  const el = event.target as HTMLSelectElement;
  if (el.value === "skill") {
    el.value = "";
    skill.value = true;
    nextTick(() => input.value?.focus());
    return;
  }
  const item = examples[Number(el.value)];
  if (item) edit(item.text);
  el.value = "";
}
function settings() {
  emit("settings", provider.value);
}
function resize() {
  const el = input.value;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}
watch(text, resize, { flush: "post" });
watch([provider, text, model, () => credentials?.revision.value], () => {
  error.value = "";
});
onBeforeUnmount(cancel);
function cancel() {
  pending.value?.abort();
  pending.value = undefined;
  if (inFlightText.value) text.value = inFlightText.value;
  inFlightText.value = "";
}
async function showLatest() {
  await nextTick();
  const region = pane.value;
  if (region)
    region.scrollTop =
      region.lastElementChild instanceof HTMLElement
        ? region.lastElementChild.offsetTop
        : region.scrollHeight;
}
function edit(value: string, isJSON = false) {
  skill.value = isJSON;
  text.value = value;
  nextTick(() => input.value?.focus());
}
async function copySkill() {
  try {
    await navigator.clipboard.writeText(
      source.value.trim() ? guidePrompt(source.value) : guideSkill,
    );
    showMessage(
      "success",
      source.value.trim() ? "已复制 Skill 和原文" : "已复制 Skill",
    );
  } catch {
    error.value = "无法访问剪贴板，请展开提示词手动复制。";
  }
}
function openBench() {
  bench.value = true;
  dialog.value?.showModal();
}
function sendKey(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229 || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat && text.value.trim()) run();
}
async function run() {
  if (pending.value || props.busy || !text.value.trim()) return;
  const value = text.value;
  const id = preset.value;
  const viaSkill = skill.value;
  if (!viaSkill && value.length > GUIDE_LAB_MAX_TEXT_LENGTH) {
    error.value = "原文超过 2 万字，请分段输入。";
    return;
  }
  const start = performance.now();
  error.value = "";
  const task = new AbortController();
  pending.value = task;
  try {
    let raw: unknown;
    let data: Turn["data"];
    let label: string = viaSkill
      ? "外部 Skill"
      : providers.value[provider.value];
    if (viaSkill) raw = value;
    else if (provider.value === "local") {
      data = analyzeGuide(value, props.heroes);
      raw = data.draft;
    } else {
      const selected = provider.value;
      if (!credentials) throw new Error("无法读取 AI 服务设置。");
      await credentials.ready;
      if (task.signal.aborted) return;
      if (selected !== provider.value) return;
      if (needsSettings.value) {
        settings();
        return;
      }
      const name = model.value;
      const level = effort.value;
      const effortTag =
        level === "none" ? "不思考" : level ? "思考" + effortLabels[level] : "";
      label = id
        ? [modelDisplay.value, effortTag].filter(Boolean).join(" · ")
        : label + " · " + name;
      const service = custom.value;
      if (!id && !service) throw new Error("服务已移除，请重新选择。");
      const connection = id
        ? {
            preset: id,
            model: name,
            effort: level,
            reportedEfforts: reportedEfforts.value,
            apiKey: await credentials.read(id),
          }
        : {
            endpoint: service!.endpoint,
            model: name,
            apiKey: await credentials.read(service!.id, service!.endpoint),
          };
      if (task.signal.aborted) return;
      inFlightText.value = value;
      text.value = "";
      void showLatest();
      raw = await requestGuide({
        ...connection,
        text: value,
        signal: task.signal,
      });
      if (task.signal.aborted) return;
    }
    const draft = parseGuideDraft(raw);
    turns.value.push({
      text: value,
      label,
      viaSkill,
      data: diagnostics ? data : undefined,
      draft,
      duration: Math.round(performance.now() - start),
      expanded: false,
    });
    active.value = turns.value.length - 1;
    text.value = "";
    inFlightText.value = "";
    await showLatest();
  } catch (e) {
    if (!task.signal.aborted) {
      if (inFlightText.value) text.value = inFlightText.value;
      inFlightText.value = "";
      await nextTick();
      error.value = e instanceof Error ? e.message : "分析失败，请重试。";
    }
  } finally {
    if (pending.value === task) pending.value = undefined;
  }
}
</script>
<template>
  <section
    class="ai-panel"
    aria-label="AI 助手"
    @keydown.stop
    @paste.stop
    @copy.stop
  >
    <header>
      <h2>AI 助手</h2>
      <div class="bar">
        <button
          v-if="diagnostics && !skill && provider === 'local'"
          type="button"
          class="link"
          @click="openBench"
        >
          模型实测
        </button>
        <button
          type="button"
          class="icon-button"
          title="设置 AI 服务"
          aria-label="设置 AI 服务"
          :disabled="!!pending"
          @click="settings"
        >
          <Setting />
        </button>
      </div>
    </header>
    <div class="ai-scroll" ref="pane">
      <div class="ai-welcome" v-if="!turns.length && !inFlightText">
        <MagicStick class="wand" />
        <h3>将攻略文字转成一图流</h3>
        <p class="meta">整理对局条件、阵容和御魂配置</p>
        <div class="examples" v-if="!skill">
          <span class="meta">试试这些示例</span>
          <button
            v-for="item in examples"
            :key="item.title"
            type="button"
            :disabled="!!pending"
            @click="edit(item.text)"
          >
            {{ item.title }}<TopRight />
          </button>
        </div>
      </div>
      <article v-for="(turn, i) in turns" :key="i" class="ai-turn">
        <div class="user-message">
          <p :class="{ clamped: !turn.expanded }">{{ turn.text }}</p>
          <div class="bar">
            <button
              v-if="turn.text.length > 35 || turn.text.includes('\n')"
              class="link"
              @click="turn.expanded = !turn.expanded"
            >
              {{ turn.expanded ? "收起" : "展开原文" }}
            </button>
            <button
              class="icon-button"
              :disabled="!!pending"
              aria-label="重新编辑原文"
              title="重新编辑原文"
              @click="edit(turn.text, turn.viaSkill)"
            >
              <EditPen />
            </button>
          </div>
        </div>
        <button
          class="response-label"
          :aria-expanded="i === active"
          @click="active = active === i ? -1 : i"
        >
          <span>{{ turn.label }}</span>
          <small>{{
            turn.duration < 1000
              ? turn.duration + " ms"
              : (turn.duration / 1000).toFixed(1) + " s"
          }}</small>
          <ArrowDown />
        </button>
        <GuideResponse
          v-if="i === active"
          v-model="turn.draft"
          :original="turn.viaSkill ? undefined : turn.text"
          :data="turn.data"
          :busy="busy || !!pending"
          :add-guide="addGuide"
          :append-guide="appendGuide"
        />
      </article>
      <article v-if="inFlightText" class="ai-turn" role="status">
        <div class="user-message">
          <p class="clamped">{{ inFlightText }}</p>
        </div>
        <p class="meta waiting">正在分析攻略…</p>
      </article>
    </div>
    <div v-if="error" class="error" role="alert">{{ error }}</div>
    <div class="compose-area">
      <div v-if="skill" class="skill-prompt">
        <details>
          <summary>查看提示词</summary>
          <textarea
            readonly
            :value="source.trim() ? guidePrompt(source) : guideSkill"
            aria-label="提示词"
          />
        </details>
        <button class="link" @click="copySkill">
          <CopyDocument />{{
            source.trim() ? "复制 Skill 和原文" : "复制 Skill"
          }}
        </button>
      </div>
      <button
        v-else-if="needsSettings"
        class="flow-action setup-link"
        @click="settings"
      >
        <Setting />配置 {{ providers[provider] }}<TopRight />
      </button>
      <div class="compose-box">
        <textarea
          ref="input"
          v-model="text"
          :aria-label="skill ? 'AI 返回的 JSON' : '攻略原文'"
          :placeholder="
            skill
              ? '粘贴外部 AI 返回的 JSON'
              : turns.length
                ? '粘贴下一段攻略，单独分析'
                : '粘贴攻略原文…'
          "
          :disabled="!!pending"
          rows="2"
          spellcheck="false"
          @keydown.enter="sendKey"
        />
        <div class="compose-tools">
          <label class="pick-tool plus" title="示例与外部 Skill" v-if="!skill"
            ><Plus />
            <select
              aria-label="载入攻略示例"
              value=""
              :disabled="!!pending"
              @change="pickExample"
            >
              <option disabled value="">载入攻略示例</option>
              <option v-for="(ex, i) in examples" :value="i" :key="i">
                {{ ex.title }}
              </option>
              <option value="skill">使用外部 Skill…</option>
            </select>
          </label>
          <button v-if="skill" class="link" @click="skill = false">
            返回攻略输入
          </button>
          <div class="tool-space"></div>
          <GuideModelPicker
            v-if="!skill"
            :selection="selection"
            :disabled="!!pending"
            @settings="settings"
          />
          <button
            v-if="pending"
            class="send"
            aria-label="取消请求"
            title="取消请求"
            @click="cancel"
          >
            <i />
          </button>
          <button
            v-else
            class="send"
            :aria-label="
              skill
                ? '读取草稿'
                : provider === 'local'
                  ? '分析攻略'
                  : '发送并分析'
            "
            title="发送（Enter），换行（Shift + Enter）"
            :disabled="busy || !text.trim()"
            @click="run"
          >
            <Top />
          </button>
        </div>
      </div>
    </div>
    <dialog
      v-if="diagnostics"
      ref="dialog"
      class="ai-bench"
      aria-label="手位小模型实测"
      @keydown.stop
    >
      <button aria-label="关闭模型实测" class="exit" @click="dialog?.close()">
        ×
      </button>
      <GuideBenchmark v-if="bench" />
    </dialog>
  </section>
</template>
<style>
.ai-panel {
  --blue: var(--el-color-primary);
  --muted: var(--el-text-color-secondary);
  --line: var(--el-border-color);
  --soft: var(--el-fill-color-light);
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  font-size: var(--flow-text, 13px);
  line-height: 1.55;
  overflow-wrap: anywhere;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
}
.ai-panel * {
  box-sizing: border-box;
}
.ai-panel h2,
.ai-panel h3,
.ai-panel p {
  margin: 0;
}
.ai-panel h2 {
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
}
.ai-panel header,
.ai-panel .bar,
.ai-panel .option,
.ai-panel .mode {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.ai-panel .bar {
  flex-wrap: wrap;
}
.ai-panel header {
  min-height: var(--flow-panel-head, 40px);
  padding: 0 12px;
  border-bottom: 1px solid var(--line);
}
.ai-panel .ai-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
.ai-panel .ai-group,
.ai-panel .field,
.ai-panel .change {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ai-panel .ai-group {
  padding: 12px;
  border: 0;
}
.ai-panel :where(button, select, textarea, input:not([type="checkbox"])) {
  font: inherit;
  color: inherit;
  font-size: 13px;
  min-width: 0;
  max-width: 100%;
  border: 1px solid var(--line);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-bg-color);
  padding: 4px 8px;
  line-height: 1.5;
  min-height: var(--flow-control, 28px);
}
.ai-panel :is(textarea, input:not([type="checkbox"])) {
  width: 100%;
}
.ai-panel textarea {
  resize: vertical;
  min-height: 60px;
  padding: 8px;
  line-height: 1.65;
}
.ai-panel .bar input:not([type="checkbox"]) {
  flex: 1;
}
.ai-panel .mode button {
  flex: 1;
}
.ai-panel :is(button, summary, select) {
  cursor: pointer;
}
.ai-panel :is(button, select):hover:enabled,
.ai-panel button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--blue);
}
.ai-panel button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.ai-panel .primary,
.ai-panel button.primary:hover:enabled {
  background: var(--blue);
  color: var(--fc-on-accent, #fff);
  border-color: var(--blue);
  font-weight: 600;
  min-height: 32px;
}
.ai-panel .primary:hover:enabled {
  filter: brightness(0.95);
}
.ai-panel button.link {
  background: transparent;
  color: var(--blue);
  border-color: transparent;
  font-size: 12px;
  padding: 1px 3px;
}
.ai-panel .meta,
.ai-panel .caution,
.ai-panel .error {
  font-size: 12px;
  color: var(--muted);
}
.ai-panel .caution {
  color: var(--fc-warning, #915311);
}
.ai-panel .error,
.ai-panel .miss {
  color: var(--el-color-danger);
}
.ai-panel .error {
  padding: 8px 12px;
  max-height: 100px;
  overflow: auto;
}
.ai-panel .match {
  color: var(--el-color-success);
}
.ai-panel .section {
  border-top: 1px solid var(--line);
  padding: 8px 0;
}
.ai-panel .section > summary {
  font-weight: 600;
}
.ai-panel .section[open] > * + * {
  margin-top: 8px;
}
.ai-panel .section .change,
.ai-panel .checks .change {
  padding: 8px;
  background: var(--soft);
  border-radius: 5px;
}
.ai-panel input[type="checkbox"] {
  vertical-align: middle;
  accent-color: var(--blue);
}
.ai-panel .ai-bench {
  margin: auto;
  width: min(940px, 94vw);
  max-height: 88dvh;
  overflow: auto;
  color: inherit;
  background: var(--el-bg-color);
  border: 0;
  border-radius: 10px;
  padding: 0;
}
.ai-bench::backdrop {
  background: rgb(15 23 42 / 35%);
}
.ai-bench .exit {
  position: absolute;
  top: 14px;
  right: 14px;
  border: none;
  font-size: 20px;
}
.ai-bench .bench > .bar:first-child {
  padding-right: 34px;
}
.ai-bench .seq {
  margin-right: 8px;
  color: var(--muted);
}
@media (max-width: 719px) {
  .ai-panel :is(button, select, input:not([type="checkbox"])) {
    min-height: 34px;
  }
  .ai-panel :is(input:not([type="checkbox"]), textarea) {
    font-size: 16px;
  }
}
.ai-panel {
  container: assistant / size;
}
.ai-panel .ai-scroll {
  position: relative;
}
.ai-panel .icon-button,
.ai-panel .send,
.ai-panel .setup-link,
.ai-panel .response-label,
.ai-panel .skill-prompt button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 0;
  background: transparent;
  min-height: 26px;
  padding: 4px;
  color: var(--el-text-color-regular);
}
.ai-panel .icon-button svg,
.ai-panel .plus svg {
  width: 16px;
  height: 16px;
}
.ai-panel .ai-welcome {
  padding: clamp(14px, 13cqh, 120px) 16px 16px;
  text-align: center;
}
.ai-panel .ai-welcome .wand {
  width: 28px;
  height: 28px;
  color: var(--blue);
  margin-bottom: 8px;
}
.ai-panel .ai-welcome h3 {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 4px;
}
.ai-panel .examples {
  margin: 24px auto 0;
  max-width: 302px;
  display: grid;
  gap: 7px;
  text-align: left;
}
.ai-panel .examples button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  color: var(--el-text-color-regular);
  border-radius: 8px;
  border-color: var(--el-border-color-lighter);
}
.ai-panel .examples svg,
.ai-panel .setup-link svg,
.ai-panel .skill-prompt svg {
  width: 14px;
  height: 14px;
}
.ai-panel .examples svg {
  color: var(--muted);
}
.ai-panel .waiting {
  padding: 4px 12px 12px;
}
.ai-panel .ai-turn {
  padding-top: 12px;
}
.ai-panel .user-message {
  width: fit-content;
  max-width: 88%;
  margin: 0 10px 9px auto;
  background: var(--el-color-primary-light-9);
  border-radius: 14px 14px 4px 14px;
  padding: 9px 11px 4px;
  white-space: pre-wrap;
}
.ai-panel .user-message p {
  line-height: 1.65;
}
.ai-panel .user-message .clamped {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
.ai-panel .user-message .bar {
  justify-content: flex-end;
}
.ai-panel .user-message .bar button {
  min-height: 22px;
}
.ai-panel .response-label {
  width: 100%;
  justify-content: flex-start;
  gap: 7px;
  padding: 5px 12px;
  font-weight: 600;
  font-size: 12px;
}
.ai-panel .response-label small {
  font-weight: 400;
  color: var(--muted);
  white-space: nowrap;
  font-size: 11px;
}
.ai-panel .response-label svg {
  margin-left: auto;
  width: 12px;
  height: 12px;
  flex: none;
}
.ai-panel .response-label[aria-expanded="false"] svg {
  transform: rotate(-90deg);
}
.ai-panel .ai-group.result {
  padding-top: 0;
}
.ai-panel .compose-area {
  flex: none;
  padding: 6px 9px 10px;
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
  max-height: 66%;
  overflow: auto;
}
.ai-panel .compose-box {
  padding: 6px;
  border-radius: 16px;
  border: 1px solid var(--line);
  box-shadow: 0 2px 6px rgb(20 37 66 / 5%);
  background: var(--el-bg-color);
}
.ai-panel .compose-box:focus-within {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 0 0 2px var(--el-color-primary-light-9);
}
.ai-panel .compose-box textarea {
  display: block;
  background: transparent;
  min-height: 44px;
  max-height: clamp(52px, 28cqh, 176px);
  resize: none;
  padding: 4px 6px 8px;
  border: 0;
  outline: 0;
  line-height: 1.55;
}
.ai-panel .compose-tools {
  display: flex;
  align-items: center;
  gap: 1px;
}
.ai-panel .pick-tool {
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  font-weight: 500;
  font-size: 12px;
  gap: 3px;
  white-space: nowrap;
  height: 28px;
  padding: 0 4px;
  flex: none;
  min-width: 0;
}
.ai-panel .pick-tool:hover {
  background: var(--soft);
}
.ai-panel .pick-tool:focus-within {
  outline: 1px solid var(--blue);
}
.ai-panel .pick-tool select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  min-height: 0;
}
.ai-panel .tool-space {
  flex: 1 1 auto;
}
.ai-panel .plus {
  width: 25px;
}
.ai-panel .plus svg {
  width: 18px;
  height: 18px;
}
.ai-panel .send {
  width: 29px;
  height: 29px;
  margin-left: 3px;
  flex: none;
  color: white;
  background: var(--blue);
  border-radius: 50%;
  min-height: 0;
}
.ai-panel .send:disabled {
  opacity: 1;
  background: var(--el-color-primary-light-5);
}
.ai-panel button.send:hover:enabled {
  background: var(--el-color-primary-dark-2);
  color: white;
}
.ai-panel .send svg {
  height: 18px;
  width: 18px;
  stroke: currentColor;
  stroke-width: 1;
}
.ai-panel .send i {
  display: block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: currentColor;
}
.ai-panel .skill-prompt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  font-size: 12px;
}
.ai-panel .skill-prompt details[open] {
  width: 100%;
}
.ai-panel .setup-link {
  padding: 5px 10px;
  font-size: var(--flow-text, 13px);
  justify-self: start;
}
@container assistant (max-width:300px) {
  .ai-panel .pick-tool {
    padding: 0 3px;
    gap: 1px;
  }
}
@container assistant (max-width:267px) {
  .ai-panel .compose-area {
    padding-inline: 6px;
  }
  .ai-panel .compose-box {
    padding-inline: 4px;
  }
  .ai-panel .plus {
    width: 22px;
  }
}
@container assistant (max-height:360px) {
  .ai-panel .ai-welcome {
    padding: 12px;
  }
  .ai-panel .ai-welcome .wand,
  .ai-panel .ai-welcome p,
  .ai-panel .examples .meta {
    display: none;
  }
  .ai-panel .examples {
    margin-top: 10px;
  }
  .ai-panel .compose-box textarea {
    min-height: 30px;
    max-height: 50px;
  }
  .ai-panel .compose-area {
    padding-block: 4px;
  }
}
@media (max-width: 719px) {
  .ai-panel .pick-tool {
    height: 34px;
  }
  .ai-panel .send {
    width: 34px;
    height: 34px;
  }
}
</style>
