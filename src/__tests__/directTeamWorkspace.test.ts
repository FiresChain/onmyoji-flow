import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type LogicFlow from "@logicflow/core";
import { defineComponent, h, nextTick } from "vue";
import { useFilesStore } from "@/ts/useStore";
import {
  createLogicFlowScope,
  destroyLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";
import { useTeamPasteChoices } from "@/components/composables/useTeamPasteChoices";
import { useDojoWorkspace } from "@/components/composables/useDojoWorkspace";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { DefaultNodeStyle, type GraphDocument } from "@/ts/schema";

const decode = vi.hoisted(() => vi.fn());
const scan = vi.hoisted(() => vi.fn());
const attach = vi.hoisted(() => vi.fn());
vi.mock("@/utils/pastedImageNode", () => ({
  preparePastedImage: async (file: File) => ({
    url: file.name,
    width: 320,
    height: 240,
  }),
  insertPastedImage: attach,
}));
vi.mock("@/utils/teamCodeService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/teamCodeService")>()),
  createTeamCodeBatchDecoder: () => decode,
  decodeTeamCodeFromQrImage: scan,
}));
vi.mock("@/ts/useGlobalMessage", () => ({
  useGlobalMessage: () => ({ showMessage: vi.fn() }),
}));

const sample = {
  teamName: "清理见习",
  slotCount: 6,
  formation: {
    version: 1,
    members: Array.from({ length: 6 }, (_, index) => ({
      index,
      kind: index ? "shikigami" : "onmyoji",
      occupied: index < 2,
      id: index === 0 ? 10 : index === 1 ? 389 : null,
      skills: [],
      yuhunSetGroups: [],
      twoPieceEffectIds: [],
    })),
  },
  entities: [
    {
      index: 1,
      kind: "shikigami",
      occupied: true,
      shikigamiId: 389,
      yuhunConfigEnabled: false,
    },
  ],
  editableTargets: [],
};
const scope = createLogicFlowScope();
let choices: ReturnType<typeof useTeamPasteChoices>;
let flow: ReturnType<typeof useDojoWorkspace>;
let store: ReturnType<typeof useFilesStore>;
let graph: GraphDocument;
let dispose: () => void;
beforeEach(async () => {
  setActivePinia(createPinia());
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "direct-workspace",
        libraries: {
          shikigami: [{ id: "389", names: { zh: "须佐之男" } }],
          onmyoji: [{ id: "10", names: { zh: "晴明" } }],
          onmyojiSkill: [],
          yuhun: [],
          hunling: [],
        },
      }),
    }),
  );
  await loadAssetCatalog();
  scan.mockReset();
  attach.mockReset();
  decode.mockReset().mockResolvedValue(sample);
  store = useFilesStore();
  store.bindLogicFlowScope(scope);
  store.initializeWithPrompt();
  graph = { nodes: [], edges: [] };
  setLogicFlowInstance(
    {
      on: vi.fn(),
      off: vi.fn(),
      destroy: vi.fn(),
      clearSelectElements: vi.fn(),
      getGraphRawData: () => graph,
      getNodeModelById: () => undefined,
      getTransform: () => ({
        SCALE_X: 1,
        SCALE_Y: 1,
        TRANSLATE_X: 0,
        TRANSLATE_Y: 0,
      }),
      zoom: vi.fn(),
      translate: vi.fn(),
      render: (next: GraphDocument) => {
        graph = next;
      },
    } as unknown as LogicFlow,
    scope,
  );
  const wrapper = mount(
    defineComponent({
      setup() {
        choices = useTeamPasteChoices();
        flow = useDojoWorkspace({
          pasteChoices: choices,
          store,
          scope,
          showTree: vi.fn(),
          focusCanvas: vi.fn(),
        });
        return () => h("div");
      },
    }),
  );
  dispose = () => wrapper.unmount();
});
afterEach(() => {
  dispose();
  destroyLogicFlowInstance(scope);
  vi.unstubAllGlobals();
});

it("常规画布可切换方向，清空后才能切换模式且不会恢复旧阵容", async () => {
  const id = store.activeFileId;
  expect(flow.project.value.layout).toBe("portrait");
  flow.configure({ layout: "cover", theme: "builtin-ink" });
  await flow.importSources(id, undefined, ["#TA#first"]);
  expect(graph.nodes.some((n) => n.id.startsWith("videoCover_"))).toBe(true);
  expect(flow.roots.value[0].entries[0].title).toBe("清理见习");
  flow.configure({ layout: "portrait" });
  expect(
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url,
    ),
  ).toBe(true);
  const again = flow.importSources(id, undefined, ["#TA#first"]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  choices.answer("convert");
  await again;
  expect(flow.roots.value[0].entries).toHaveLength(2);
  const drawn = graph;
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("portrait");
  expect(graph).toBe(drawn);

  graph = { nodes: [], edges: [] };
  expect(flow.modeSwitchDisabledReason(id)).toBeUndefined();
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("dojo");
  expect(flow.project.value.entries).toHaveLength(0);
  expect(flow.selected.value).toBe("");
  expect(graph.nodes).toHaveLength(0);
  expect(flow.project.value.theme).toBe("builtin-ink");
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("portrait");
  expect(graph.nodes).toHaveLength(0);
  expect(decode).toHaveBeenCalledTimes(1);
  expect(store.fileList).toHaveLength(1);
  expect(JSON.stringify(store.fileList)).not.toContain("#TA#first");
});

it("活动画布按实时节点和连线判断，非活动画布按保存图判断", async () => {
  const id = store.activeFileId;
  const file = store.getTab(id)!;
  const blank = { nodes: [], edges: [] };
  const withNote = {
    nodes: [
      { id: "note", type: "text", properties: { style: DefaultNodeStyle } },
    ],
    edges: [],
  };
  const reason = "只有空白画布可以切换模式";
  file.graphRawData = blank;
  graph = withNote;
  expect(flow.modeSwitchDisabledReason(id)).toBe(reason);
  await flow.switchMode(id);
  expect(graph).toBe(withNote);
  expect(flow.project.value.layout).toBe("portrait");

  graph = {
    nodes: [],
    edges: [{ id: "edge", sourceNodeId: "a", targetNodeId: "b" }],
  };
  expect(flow.modeSwitchDisabledReason(id)).toBe(reason);
  await flow.switchMode(id);
  expect(graph.edges).toHaveLength(1);
  expect(flow.project.value.layout).toBe("portrait");

  graph = blank;
  flow.create(true);
  const activeId = store.activeFileId;
  file.graphRawData = withNote;
  expect(flow.modeSwitchDisabledReason(id)).toBe(reason);
  await flow.switchMode(id);
  expect(store.activeFileId).toBe(activeId);
  expect(store.getTab(id)?.teamOutput?.layout).not.toBe("dojo");

  file.graphRawData = blank;
  expect(flow.modeSwitchDisabledReason(id)).toBeUndefined();
  await flow.switchMode(id);
  expect(store.activeFileId).toBe(id);
  expect(flow.project.value.layout).toBe("dojo");
});

it("导入尚未完成时切走标签，迟到的结果不能改动任一画布", async () => {
  let resolve!: (value: typeof sample) => void;
  decode.mockReturnValueOnce(
    new Promise<typeof sample>((done) => {
      resolve = done;
    }),
  );
  const load = flow.importSources(store.activeFileId, undefined, [
    "#TA#pending",
  ]);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
  flow.create(true);
  await nextTick();
  resolve(sample);
  await load;
  expect(flow.project.value.layout).toBe("dojo");
  expect(flow.busy.value).toBe(false);
  expect(flow.roots.value.map((r) => r.entries.length)).toEqual([0, 0]);
  expect(graph.nodes).toHaveLength(0);
});

const clipboardCode = "#TA#eJxrZ2RlmjaDn8mGYdIkJtZJ";
const clipboardImage = new File(["sample"], "剪贴板.png", {
  type: "image/png",
});

it("粘贴时本地排除无二维码、非阵容二维码和格式错误的伪阵容码", async () => {
  scan
    .mockRejectedValueOnce(new Error("未识别到二维码"))
    .mockResolvedValueOnce("https://example.invalid/")
    .mockResolvedValueOnce("#TA#not_a_valid_team_code");
  await flow.pasteInputs(store.activeFileId, undefined, [
    clipboardImage,
    clipboardImage,
    clipboardImage,
  ]);
  expect(attach).toHaveBeenCalledTimes(3);
  expect(decode).not.toHaveBeenCalled();
  expect(flow.failures.value).toEqual([]);
  expect(store.getTab()?.name).toBe("画布 1");
});

it("首次粘贴按标题命名，追加另一码、重开和手动命名都不再自动改名", async () => {
  const id = store.activeFileId;
  scan.mockResolvedValueOnce(clipboardCode);
  await flow.pasteInputs(id, undefined, [clipboardImage]);
  expect(store.getTab()?.label).toBe(sample.teamName);
  expect(attach).not.toHaveBeenCalled();
  decode.mockResolvedValueOnce({ ...sample, teamName: "第二套" });
  await flow.pasteInputs(id, undefined, [clipboardCode + "AAAA"]);
  expect(flow.project.value.entries.map((e) => e.title)).toEqual([
    sample.teamName,
    "第二套",
  ]);
  expect(store.getTab()?.name).toBe(sample.teamName);
  const doc = JSON.parse(
    JSON.stringify({
      fileList: store.fileList,
      schemaVersion: "1.0.0",
      activeFileId: id,
    }),
  );
  expect(store.importData(doc)).toBe(true);
  expect(store.getTab()?.isDefaultName).toBe(false);
  graph = { nodes: [], edges: [] };
  flow.create(false);
  const next = store.activeFileId;
  store.renameFile(next, "自定义");
  await flow.pasteInputs(next, undefined, [clipboardCode]);
  expect(store.getTab()?.name).toBe("自定义");
});

it("切换画布后，旧的图片识别结果不能落到新页", async () => {
  let release!: (result: string) => void;
  scan.mockReturnValueOnce(
    new Promise<string>((resolve) => {
      release = resolve;
    }),
  );
  const pending = flow.pasteInputs(store.activeFileId, undefined, [
    clipboardImage,
  ]);
  await vi.waitFor(() => expect(scan).toHaveBeenCalledOnce());
  flow.create(false);
  release("unrelated");
  await pending;
  expect(attach).not.toHaveBeenCalled();
  expect(decode).not.toHaveBeenCalled();
});

it("先在本地决定是否只贴图片，记住首次偏好后不再扫描图片", async () => {
  choices.settings.mode = "ask";
  scan.mockResolvedValue(clipboardCode);
  const paste = flow.pasteInputs(store.activeFileId, undefined, [
    clipboardImage,
  ]);
  await vi.waitFor(() =>
    expect(choices.prompt.value).toMatchObject({
      hasImage: true,
      duplicates: 0,
    }),
  );
  expect(decode).not.toHaveBeenCalled();
  choices.answer("image", true);
  await paste;
  await flow.pasteInputs(store.activeFileId, undefined, [clipboardImage]);
  expect(scan).toHaveBeenCalledOnce();
  expect(decode).not.toHaveBeenCalled();
  expect(attach).toHaveBeenCalledTimes(2);
  expect(store.getTab()?.isDefaultName).toBe(true);
  expect(useTeamPasteChoices().settings.mode).toBe("image");
});
it("同画布重复粘贴允许取消、仅贴原图或再次生成，重复偏好独立且不误用到纯文字", async () => {
  const id = store.activeFileId;
  scan.mockResolvedValue(clipboardCode);
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const first = graph;
  const paste = flow.pasteInputs(id, undefined, [clipboardImage]);
  await vi.waitFor(() =>
    expect(choices.prompt.value).toMatchObject({
      title: "清理见习",
      hasImage: true,
      duplicates: 1,
    }),
  );
  choices.answer("cancel", true);
  await paste;
  expect(graph).toBe(first);
  expect(choices.settings.repeat).toBe("ask");
  const image = flow.pasteInputs(id, undefined, [clipboardImage]);
  await vi.waitFor(() => expect(choices.prompt.value).toBeDefined());
  choices.answer("image", true);
  await image;
  await flow.pasteInputs(id, undefined, [clipboardImage]);
  expect(attach).toHaveBeenCalledTimes(2);
  expect(choices.settings.mode).toBe("auto");
  const text = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.hasImage).toBe(false));
  choices.answer("convert", true);
  await text;
  expect(choices.settings.repeat).toBe("convert");
  expect(flow.project.value.entries).toHaveLength(2);
  expect(decode).toHaveBeenCalledOnce();
});
it("批次内和已有的重复码一次确认，默认跳过时仅解码新码", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const next = clipboardCode + "AAAA";
  const load = flow.importSources(id, undefined, [clipboardCode, next, next]);
  await vi.waitFor(() =>
    expect(choices.prompt.value).toMatchObject({
      batch: true,
      count: 3,
      duplicates: 2,
    }),
  );
  expect(decode).toHaveBeenCalledOnce();
  choices.answer("skip");
  await load;
  expect(decode).toHaveBeenCalledTimes(2);
  expect(flow.project.value.entries).toHaveLength(2);
  const all = flow.importSources(id, undefined, [next, next]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(2));
  choices.answer("convert");
  await all;
  expect(flow.project.value.entries).toHaveLength(4);
  expect(decode).toHaveBeenCalledTimes(2);
});
it("跨画布不判重，切走会取消正在等待选择的导入", async () => {
  const id = store.activeFileId;
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const stale = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.duplicates).toBe(1));
  flow.create(false);
  await stale;
  expect(choices.prompt.value).toBeUndefined();
  expect(store.getTab(id)?.teamOutput?.entries).toHaveLength(1);
  graph = { nodes: [], edges: [] };
  await flow.pasteInputs(store.activeFileId, undefined, [clipboardCode]);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(choices.prompt.value).toBeUndefined();
});
it("隐藏二维码重开后可以只恢复原码，不复制队伍", async () => {
  const id = store.activeFileId;
  flow.configure({ showQr: false });
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  const doc = JSON.parse(
    JSON.stringify({
      fileList: store.fileList,
      schemaVersion: "1.0.0",
      activeFileId: id,
    }),
  );
  store.importData(doc);
  const restore = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.missing).toBe(1));
  choices.answer("restore");
  await restore;
  flow.configure({ showQr: true });
  expect(flow.project.value.entries).toHaveLength(1);
  expect(
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url,
    ),
  ).toBe(true);
  expect(decode).toHaveBeenCalledOnce();
});

it("树留白粘贴按新画布查重，保留当前画布，下一次粘贴追加到新页", async () => {
  const first = store.activeFileId;
  await flow.pasteInputs(first, undefined, [clipboardCode]);
  const previous = JSON.stringify(store.getTab(first)?.graphRawData);
  flow.pasteNew.value = true;
  await flow.pasteInputs(first, undefined, [clipboardCode]);
  expect(store.fileList).toHaveLength(2);
  expect(flow.pasteNew.value).toBe(false);
  expect(store.activeFileId).not.toBe(first);
  expect(store.getTab()?.name).toBe(sample.teamName);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(JSON.stringify(store.getTab(first)?.graphRawData)).toBe(previous);
  await flow.pasteInputs(store.activeFileId, undefined, [
    clipboardCode + "AAAA",
  ]);
  expect(flow.project.value.entries).toHaveLength(2);
  expect(store.fileList).toHaveLength(2);
});

it("树留白粘贴取消、无效文字和解码失败不会创建空白页", async () => {
  const id = store.activeFileId;
  flow.pasteNew.value = true;
  choices.settings.mode = "ask";
  const load = flow.pasteInputs(id, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value).toBeDefined());
  choices.answer("cancel");
  await load;
  await flow.pasteInputs(id, undefined, ["#TA#broken"]);
  expect(decode).not.toHaveBeenCalled();
  choices.settings.mode = "auto";
  decode.mockRejectedValueOnce(new Error("无效阵容"));
  await flow.pasteInputs(id, undefined, [clipboardCode]);
  expect(store.fileList).toHaveLength(1);
  expect(store.activeFileId).toBe(id);
  expect(flow.pasteNew.value).toBe(true);
  await flow.activate(id);
  expect(flow.pasteNew.value).toBe(false);
});

it("批量导入中途取消会放弃整批，迟到的结果不会解除下一批的遮罩", async () => {
  const id = store.activeFileId;
  const before = graph;
  let late!: (data: typeof sample) => void;
  let finish!: (data: typeof sample) => void;
  decode
    .mockResolvedValueOnce(sample)
    .mockReturnValueOnce(
      new Promise<typeof sample>((resolve) => {
        late = resolve;
      }),
    )
    .mockReturnValueOnce(
      new Promise<typeof sample>((resolve) => {
        finish = resolve;
      }),
    );
  const first = flow.importSources(id, undefined, [
    clipboardCode,
    clipboardCode + "AAAA",
  ]);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(2));
  expect(flow.busy.value).toBe(true);
  expect(flow.progress.value).toBe("正在导入 2 / 2");
  expect(graph).toBe(before);
  flow.cancel();
  expect(decode.mock.calls[1][1].signal.aborted).toBe(true);
  expect(flow.busy.value).toBe(false);
  expect(flow.progress.value).toBe("");
  const second = flow.importSources(id, undefined, [clipboardCode + "BBBB"]);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(3));
  late(sample);
  await first;
  expect(graph).toBe(before);
  expect(flow.busy.value).toBe(true);
  expect(flow.progress.value).toBe("正在导入 1 / 1");
  finish({ ...sample, teamName: "新一批" });
  await second;
  expect(flow.busy.value).toBe(false);
  expect(flow.project.value.entries.map((entry) => entry.title)).toEqual([
    "新一批",
  ]);
});

it("跨页移动沿用目标横版预设，清除来源卡片但保留未保存的独立图层，移动回来恢复原码", async () => {
  const source = store.activeFileId;
  await flow.pasteInputs(source, undefined, [clipboardCode]);
  const entry = flow.project.value.entries[0];
  flow.create(false);
  const target = store.activeFileId;
  graph = { nodes: [], edges: [] };
  flow.configure({ layout: "cover", theme: "builtin-ink", showNames: false });
  await flow.activate(source);
  graph = JSON.parse(JSON.stringify(store.getTab(source)!.graphRawData));
  graph.nodes.push({
    id: "note",
    type: "textNode",
    x: 12,
    y: 42,
    zIndex: 3,
    properties: {
      meta: { name: "手动说明" },
      style: DefaultNodeStyle,
      text: { rich: false, content: "保留我" },
    },
  });
  await flow.transfer({ fromRoot: source, toRoot: target, entryId: entry.id });
  expect(store.activeFileId).toBe(target);
  expect(flow.selected.value).toBe(entry.id);
  expect(store.getTab(source)?.teamOutput?.entries).toEqual([]);
  expect(
    (store.getTab(source)?.graphRawData as GraphDocument).nodes.map(
      (n) => n.id,
    ),
  ).toEqual(["note"]);
  expect(flow.project.value).toMatchObject({
    theme: "builtin-ink",
    layout: "cover",
    showNames: false,
  });
  expect(graph.nodes.some((n) => n.id.startsWith("videoCover_"))).toBe(true);
  expect(
    graph.nodes.some((n) => n.properties.templateBinding?.kind === "teamQr"),
  ).toBe(false);
  await flow.transfer({ fromRoot: target, toRoot: source, entryId: entry.id });
  expect(store.activeFileId).toBe(source);
  expect(
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url,
    ),
  ).toBe(true);
  expect(graph.nodes.some((n) => n.id === "note")).toBe(true);
  expect(decode).toHaveBeenCalledOnce();
});
it("移动会丢失手改字段时保留两页，目标页不增加阵容", async () => {
  const target = store.activeFileId;
  flow.create(false);
  const source = store.activeFileId;
  await flow.pasteInputs(source, undefined, [clipboardCode]);
  const entryId = flow.project.value.entries[0].id;
  const title = graph.nodes.find(
    (n) =>
      n.properties.templateBinding?.kind === "text" &&
      n.properties.templateBinding.field === "teamName",
  )!;
  title.properties.text!.content = "手工调整";
  await flow.transfer({ fromRoot: source, toRoot: target, entryId });
  expect(store.activeFileId).toBe(source);
  expect(flow.project.value.entries.map((e) => e.id)).toEqual([entryId]);
  expect(title.properties.text!.content).toBe("手工调整");
  expect(store.getTab(target)?.teamOutput).toBeUndefined();
});
it("配置码拖到翻牌码再拖回时即时更新道馆匹配", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  decode.mockResolvedValueOnce({
    ...sample,
    teamName: "配装",
    entities: [{ ...sample.entities[0], yuhunConfigEnabled: true }],
    editableTargets: [
      {
        entityIndex: 1,
        shikigamiId: 389,
        yuhunConfigEnabled: true,
        metricId: 7,
      },
    ],
  });
  await flow.importSources(id, undefined, [
    clipboardCode,
    clipboardCode + "AAAA",
  ]);
  const entryId = flow.project.value.entries[0].id;
  expect(flow.summary.value?.matched).toBe(1);
  await flow.transfer({ fromRoot: id, toRoot: id, entryId, role: "battle" });
  expect(flow.summary.value?.configs).toHaveLength(0);
  expect(flow.summary.value?.battles).toHaveLength(2);
  await flow.transfer({ fromRoot: id, toRoot: id, entryId, role: "config" });
  expect(flow.summary.value?.matched).toBe(1);
  expect(decode).toHaveBeenCalledTimes(2);
});

it("重开无二维码封面后可移入竖版，补原图会直接显示二维码并保持目标预设", async () => {
  const target = store.activeFileId;
  flow.configure({ layout: "portrait", theme: "builtin-sakura", showQr: true });
  flow.create(false);
  const source = store.activeFileId;
  flow.configure({ layout: "cover" });
  await flow.pasteInputs(source, undefined, [clipboardCode]);
  const entryId = flow.project.value.entries[0].id;
  const doc = JSON.parse(
    JSON.stringify({
      fileList: store.fileList,
      schemaVersion: "1.0.0",
      activeFileId: source,
    }),
  );
  store.importData(doc);
  const visibleQr = () =>
    graph.nodes.some(
      (n) =>
        n.properties.templateBinding?.kind === "teamQr" &&
        n.properties.image?.url &&
        n.properties.meta?.visible !== false,
    );
  await flow.transfer({ fromRoot: source, toRoot: target, entryId });
  expect(store.activeFileId).toBe(target);
  expect(flow.project.value).toMatchObject({
    layout: "portrait",
    theme: "builtin-sakura",
    showQr: true,
  });
  expect(visibleQr()).toBe(false);
  const restore = flow.pasteInputs(target, undefined, [clipboardCode]);
  await vi.waitFor(() => expect(choices.prompt.value?.missing).toBe(1));
  choices.answer("restore");
  await restore;
  expect(visibleQr()).toBe(true);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(decode).toHaveBeenCalledOnce();
});
