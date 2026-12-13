<script setup>
import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  nextTick,
  provide,
  ref,
  shallowRef,
  watch,
} from "vue";
import { samples, pictures } from "virtual:guide-samples";
import { originals } from "./originals";
import {
  instantiateTeamTemplate,
  validateTeamTemplate,
} from "@/utils/teamTemplate";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import { stackTeamCards } from "@/utils/teamCardLayout";
import { resolvePresentation } from "@/utils/guidePresentation";
import TeamGuideComparison from "@/components/templates/TeamGuideComparison.vue";
import TemplateTrialStudio from "@/components/templates/TemplateTrialStudio.vue";
import TeamPresentationOptions from "@/components/templates/TeamPresentationOptions.vue";
import textNode from "@/components/flow/nodes/common/TextNode.vue";
import assetSelector from "@/components/flow/nodes/common/AssetSelectorNode.vue";
import vectorNode from "@/components/flow/nodes/common/VectorNode.vue";
import imageNode from "@/components/flow/nodes/common/ImageNode.vue";

// Only the display copy uses embedded pictures. Exports keep native asset paths.
const views = { textNode, assetSelector, vectorNode, imageNode };
function picture(asset) {
  return asset?.avatar
    ? { ...asset, avatar: pictures[asset.avatar] || "" }
    : asset;
}
const Cell = defineComponent({
  props: { node: { type: Object, required: true } },
  setup({ node }) {
    const { properties: p, x, y, zIndex, type } = node;
    const display = p.selectedAsset
      ? {
          ...node,
          properties: { ...p, selectedAsset: picture(p.selectedAsset) },
        }
      : node;
    provide("getNode", () => display);
    const { width, height } = p.style;
    return () =>
      h(
        "div",
        {
          style: {
            position: "absolute",
            width: width + "px",
            height: height + "px",
            left: x - width / 2 + "px",
            top: y - height / 2 + "px",
            zIndex,
            overflow: "hidden",
          },
        },
        [h(views[type])],
      );
  },
});
const designs = ref(originals.map((t) => JSON.parse(JSON.stringify(t))));
const studio = ref();
const emptyOrigins = new Map();
const choice = ref(0);
const base = computed(() => designs.value[choice.value]);
const selected = ref(samples.find((s) => s.id === 118)?.id ?? samples[0].id);
const current = computed(() => samples.find((s) => s.id === selected.value));
const groups = [...new Set(samples.map((s) => s.scene))].map((scene) => ({
  scene,
  items: samples.filter((s) => s.scene === scene),
}));
const saved = ref(originals.map((t) => structuredClone(t.presentation)));
const options = computed({
    get: () => saved.value[choice.value],
    set: (v) => {
      saved.value[choice.value] = v;
    },
  }),
  custom = ref(false),
  compare = ref(false);
const prefs = computed(() =>
  resolvePresentation(base.value.graph, options.value),
);
const frame = ref(),
  width = ref(360),
  error = ref("");
const result = shallowRef();

const nodes = computed(
  () =>
    result.value?.graph.nodes.filter(
      (n) => n.properties.meta?.visible !== false && views[n.type],
    ) || [],
);
// Free layouts can have no background rectangle and use arbitrary canvas
// coordinates. The preview viewport follows visible content in either case.
const bounds = computed(() => {
  if (!nodes.value.length) return { x: 0, y: 0, width: 960, height: 0 };
  const list = nodes.value;
  const x = Math.min(...list.map((n) => n.x - n.properties.style.width / 2));
  const y = Math.min(...list.map((n) => n.y - n.properties.style.height / 2));
  return {
    x,
    y,
    width: Math.max(...list.map((n) => n.x + n.properties.style.width / 2)) - x,
    height:
      Math.max(...list.map((n) => n.y + n.properties.style.height / 2)) - y,
  };
});
const scale = computed(() => width.value / bounds.value.width);
const height = computed(() => bounds.value.height);

const comparisonData = computed(() => {
  const data = result.value?.data;
  return (
    data && {
      ...data,
      teamCode: "",
      members: data.members.map((m) => ({
        ...m,
        main: picture(m.main),
        yuhun: m.yuhun.map(picture),
      })),
    }
  );
});
let observer,
  revision = 0,
  qr;
async function draw() {
  const version = ++revision;
  const { payload, code } = current.value;
  error.value = "";
  try {
    const { data, root } = adaptTeamCodeDocument(payload, code);
    if (qr?.code !== code) qr = { code, image: createTeamCodeQrDataUrl(code) };
    const teamQr = await qr.image;
    if (version !== revision) return;
    const origins = new Map();
    const { graph, warnings } = instantiateTeamTemplate(
      base.value,
      { ...data, teamQr },
      prefs.value.mode,
      prefs.value,
      origins,
    );
    result.value = { graph, root, data, origins, warnings };
  } catch (e) {
    if (version !== revision) return;
    qr = null;
    result.value = undefined;
    error.value = e.message;
  }
}
watch(current, () => {
  result.value = undefined;
  draw();
});
watch(prefs, draw);
function updateDraft(graph) {
  designs.value[choice.value].graph = graph;
}
async function editNode(node) {
  const kind = node.properties.templateBinding?.kind;
  if (!kind || ["hidden", "fixed"].includes(kind)) return;
  custom.value = true;
  await nextTick();
  studio.value?.selectPreview(node.id);
}
onMounted(() => {
  const measure = () => {
    width.value = frame.value.clientWidth;
  };
  measure();
  observer = new ResizeObserver(measure);
  observer.observe(frame.value);
  draw();
});
onBeforeUnmount(() => observer?.disconnect());
function download(filename, value) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function resetDesign() {
  const original = originals[choice.value];
  designs.value[choice.value] = structuredClone(original);
  options.value = structuredClone(original.presentation);
  custom.value = false;
}
function saveStyle() {
  const original = originals[choice.value];
  const changed =
    JSON.stringify(base.value.graph) !== JSON.stringify(original.graph) ||
    JSON.stringify(
      resolvePresentation(original.graph, original.presentation),
    ) !== JSON.stringify(prefs.value);
  const label = base.value.name + (changed ? " · 自定义" : "");
  const template = validateTeamTemplate({
    ...base.value,
    presentation: prefs.value,
    id: "template-" + crypto.randomUUID(),
    name: label,
  });
  download(label + ".template.json", template);
}
function saveCard() {
  const { root, graph } = result.value;
  const fit = Math.min(0.36, 625 / height.value);
  const tab = {
    ...root.fileList[0],
    graphRawData: stackTeamCards({ nodes: [], edges: [] }, [graph]).graph,
    transform: { SCALE_X: fit, SCALE_Y: fit, TRANSLATE_X: 18, TRANSLATE_Y: 72 },
  };
  download(base.value.name + ".flow.json", { ...root, fileList: [tab] });
}
</script>
<template>
  <main>
    <section class="shelf">
      <header>
        <h1>原创阵容六式</h1>
        <span>FLOW　/　{{ samples.length }} 队</span>
      </header>
      <nav aria-label="选择模板" class="designs">
        <button
          v-for="(item, idx) in designs"
          :key="item.id"
          :aria-pressed="choice === idx"
          @click="choice = idx"
        >
          {{ item.name }}
        </button>
      </nav>
      <select class="scene" v-model="selected" aria-label="选择样例阵容">
        <optgroup v-for="g of groups" :key="g.scene" :label="g.scene">
          <option v-for="s of g.items" :key="s.id" :value="s.id">
            {{ s.scene }}　{{ s.name }}
          </option>
        </optgroup>
      </select>
      <nav aria-label="编辑模板">
        <button @click="resetDesign">还原本款</button>
        <button
          class="adjust"
          :aria-expanded="custom"
          @click="custom = !custom"
        >
          {{ custom ? "收起" : "调整字段" }}
        </button>
      </nav>
      <TemplateTrialStudio
        v-show="custom"
        ref="studio"
        :key="base.id"
        :draft="base.graph"
        v-model:preferences="options"
        :graph="result?.graph"
        :data="comparisonData"
        :origins="result?.origins ?? emptyOrigins"
        @update:draft="updateDraft"
      >
        <template #settings>
          <TeamPresentationOptions
            :graph="base.graph"
            :data="comparisonData"
            v-model="options"
          />
        </template>
      </TemplateTrialStudio>
    </section>
    <section class="viewer" ref="frame">
      <nav aria-label="预览内容">
        <button :aria-pressed="!compare" @click="compare = false">
          成图预览
        </button>
        <button :aria-pressed="compare" @click="compare = true">
          原码对照
        </button>
      </nav>
      <p v-if="error" role="alert">{{ error }}</p>
      <template v-else-if="result">
        <div
          v-if="!compare"
          class="paper"
          :style="{ height: height * scale + 'px' }"
        >
          <div
            class="print"
            :style="{
              height: height + 'px',
              width: bounds.width + 'px',
              transform:
                'scale(' +
                scale +
                ') translate(' +
                -bounds.x +
                'px,' +
                -bounds.y +
                'px)',
            }"
          >
            <Cell
              v-for="n in nodes"
              :node="n"
              :key="n.id"
              @click="editNode(n)"
            />
          </div>
        </div>
        <TeamGuideComparison
          v-else
          :data="comparisonData"
          :presentation="prefs"
          :graph="result.graph"
        />
        <footer>
          <p v-for="warning in result.warnings" :key="warning">{{ warning }}</p>
          <p>
            点成图中的式神或文字就能查看字段。配速中的「建议」由区间推算，可在「原码对照」核对原值。
          </p>
          <div class="save">
            <button @click="saveStyle">下载模板</button
            ><button @click="saveCard">下载画布</button>
          </div>
          <p>
            模板只保存设计和显示偏好。画布可在新版 Flow 中编辑。<template
              v-if="
                prefs.mode !== 'original' && prefs.rules?.hidden?.includes('qr')
              "
              >已隐藏二维码，成图不能扫码导入。</template
            >
          </p>
        </footer>
      </template>
    </section>
  </main>
</template>
<style>
:root {
  font-family:
    -apple-system, "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
  background: #edf2f1;
  color: #1c333c;
  -webkit-text-size-adjust: 100%;
}
body {
  margin: 0;
}
* {
  box-sizing: border-box;
}
main {
  max-width: 820px;
  margin: auto;
}
button,
select {
  font: inherit;
  cursor: pointer;
  border: 0;
}
.shelf {
  background: #fff;
  padding: 14px;
}
.shelf > header,
.shelf > nav,
.viewer > nav,
.save {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
}
.shelf > header span {
  font-size: 12px;
  letter-spacing: 0.07em;
  color: #486c68;
  font-weight: 650;
}
h1 {
  font-size: 20px;
  line-height: 1.2;
  margin: 0;
}
.shelf .designs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 12px;
}
.scene {
  width: 100%;
  background: #f2f6f5;
  border: 1px solid #dce9e5;
  color: #143b36;
  font-size: 16px;
  padding: 0 8px;
  height: 44px;
  margin: 12px 0;
  border-radius: 8px;
  text-overflow: ellipsis;
}
nav button,
.save button {
  padding: 0 2px;
  min-height: 42px;
  background: #e9f2ef;
  color: #194c46;
  border-radius: 7px;
  flex: 1;
  font-size: 14px;
  font-weight: 580;
}
nav button[aria-pressed="true"],
.save button:first-child {
  color: white;
  background: #096b60;
}
nav .adjust {
  background: white;
  border: 1px solid #c4d9d5;
  flex: 1.35;
}
nav .adjust[aria-expanded="true"] {
  border-color: #12675f;
  background: #fff6e5;
}
.shelf .trial-studio {
  margin-top: 12px;
  --el-color-primary: #08695f;
  --el-color-primary-light-9: #e7f6ee;
}
.shelf .presentation-options {
  margin-top: 14px;
  --el-border-color: #d6e4de;
}
.viewer {
  min-width: 0;
  background: white;
  margin-top: 9px;
}
.viewer nav {
  position: sticky;
  top: 0;
  z-index: 3;
  background: #fff;
  gap: 16px;
  padding: 0 16px;
  border-bottom: 1px solid #d6e4de;
}
.viewer nav button {
  background: #fff;
  color: #54716d;
  border: solid transparent;
  border-width: 0 0 3px;
  border-radius: 0;
}
.viewer nav button[aria-pressed="true"] {
  border-color: #096b60;
  color: #096b60;
}
.guide-comparison {
  padding: 4px 14px;
}
.paper {
  position: relative;
  overflow: hidden;
  background: #fff;
  isolation: isolate;
}
.print {
  position: relative;
  transform-origin: 0 0;
  isolation: isolate;
}
.paper .ql-editor {
  white-space: pre-wrap;
  line-height: 1.4;
}
.paper p {
  margin: 0;
}
.viewer > footer {
  padding: 1px 16px 18px;
  color: #405d59;
  line-height: 1.55;
  font-size: 14px;
  background: #edf2f1;
}
@media (min-width: 900px) {
  main {
    max-width: 1180px;
    display: grid;
    grid-template-columns: 374px minmax(0, 1fr);
    padding: 24px;
    align-items: start;
    column-gap: 24px;
  }
  .shelf {
    border-radius: 12px;
    position: sticky;
    top: 14px;
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
  }
  .viewer {
    margin: 0;
  }
}
@media (max-width: 365px) {
  .shelf {
    padding-inline: 8px;
  }
  nav {
    gap: 3px;
  }
  nav button {
    font-size: 13px;
  }
  .guide-comparison {
    padding-inline: 7px;
  }
}
</style>
