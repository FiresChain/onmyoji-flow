import { workspaceProject } from "@/utils/guideDocument";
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
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  newDojoEntry,
  replaceTeamEntryMember,
} from "@/utils/teamEntryEdit";
import { useWorkspaceEditors } from "@/components/composables/useWorkspaceEditors";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { appendGuideDraft } from "@/utils/guideLab/appendGuide";
import {
  buildDojoGraph,
  hasLegacyGuideDetails,
  hasLegacyConfigPages,
} from "@/utils/dojoGraph";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import {
  createGuideProject,
  buildGuideProjectGraph,
} from "@/utils/guideLab/guideProject";
import {
  CURRENT_SCHEMA_VERSION,
  DefaultNodeStyle,
  type GraphDocument,
} from "@/ts/schema";

const decode = vi.hoisted(() => vi.fn());
const scan = vi.hoisted(() => vi.fn());
const attach = vi.hoisted(() => vi.fn());
const confirm = vi.hoisted(() => vi.fn());
vi.mock("@/utils/flowConfirm", () => ({ confirmFlowAction: confirm }));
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
let editors: ReturnType<typeof useWorkspaceEditors>;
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
  confirm.mockReset().mockResolvedValue(undefined);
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
        editors = useWorkspaceEditors(flow);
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

it("常规画布可切换方向，移除图层后须确认删除残留阵容才切换模式", async () => {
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
  expect(confirm).not.toHaveBeenCalled();

  graph = { nodes: [], edges: [] };
  const saved = store.getTab(id)?.teamOutput;
  const selected = flow.selected.value;
  expect(flow.modeSwitchDisabledReason(id)).toBeUndefined();
  confirm.mockRejectedValueOnce("cancel");
  await flow.switchMode(id);
  expect(confirm).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "切换为 PVP 画布",
      action: "删除并切换",
      destructive: true,
    }),
  );
  expect(store.getTab(id)?.teamOutput).toBe(saved);
  expect(flow.selected.value).toBe(selected);
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("dojo");
  expect(flow.project.value.entries).toHaveLength(0);
  expect(flow.selected.value).toBe("");
  expect(graph.nodes).toHaveLength(0);
  expect(flow.project.value.theme).toBe("builtin-ink");
  await flow.switchMode(id);
  expect(flow.project.value.layout).toBe("portrait");
  expect(graph.nodes).toHaveLength(0);
  expect(confirm).toHaveBeenCalledTimes(2);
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
  expect(confirm).not.toHaveBeenCalled();
});

it.each(["切走标签", "新增图层", "更新草稿"])(
  "确认删除仅有文字攻略的 PVP 画布期间%s，原修改不生效",
  async (change) => {
    const id = store.activeFileId;
    await flow.switchMode(id);
    const original = flow.project.value;
    const draft = parseGuideDraft({
      title: "斗技翻牌",
      matchups: [{ condition: "内战", base: [{ picks: [["须佐之男"]] }] }],
    });
    flow.saveDojo(original, appendGuideDraft(original, draft));
    graph = { nodes: [], edges: [] };

    let accept!: () => void;
    confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        accept = resolve;
      }),
    );
    const switching = flow.switchMode(id);
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "切换为常规画布", destructive: true }),
    );
    if (change === "切走标签") {
      flow.create(false);
    } else if (change === "新增图层") {
      graph = {
        nodes: [
          { id: "note", type: "text", properties: { style: DefaultNodeStyle } },
        ],
        edges: [],
      };
    } else {
      const project = flow.project.value;
      flow.saveDojo(project, { ...project, title: "新标题" });
      graph = { nodes: [], edges: [] };
    }
    const output = store.getTab(id)?.teamOutput;
    const activeId = store.activeFileId;
    const currentGraph = graph;
    accept();
    await switching;
    expect(store.getTab(id)?.teamOutput).toBe(output);
    expect(workspaceProject(output)?.guide?.draft).toEqual(draft);
    expect(store.activeFileId).toBe(activeId);
    expect(graph).toBe(currentGraph);
  },
);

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
  expect(workspaceProject(store.getTab(id)?.teamOutput)?.entries).toHaveLength(
    1,
  );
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
  expect(workspaceProject(store.getTab(source)?.teamOutput)?.entries).toEqual(
    [],
  );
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
  const entryId = flow.project.value.entries.find(
    (e) => e.role === "config",
  )!.id;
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

it("修改阵容数据后只隐藏该条的原码，重开后再导入原码仍按最初的数据解码", async () => {
  const id = store.activeFileId;
  await flow.importSources(id, undefined, ["#TA#first", "#TA#second"]);
  const [a, b] = flow.project.value.entries;
  const qr = (id: string) =>
    graph.nodes.find(
      (n) =>
        n.properties.meta?.teamCardId === id &&
        n.properties.templateBinding?.kind === "teamQr",
    )?.properties.image?.url;
  expect(qr(a.id)).toBeTruthy();
  flow.saveEntry({ ...a, title: "编辑标题" });
  expect(qr(a.id)).toBeTruthy();
  const source = JSON.parse(JSON.stringify(a.source));
  source.formation.teamDescription = "先标记对方一速";
  flow.saveEntry({ ...a, source, edited: true });
  expect(qr(a.id)).toBeFalsy();
  expect(qr(b.id)).toBeTruthy();
  expect(JSON.stringify(graph)).toContain("先标记对方一速");
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
    }),
  );
  expect(store.importData(payload)).toBe(true);
  expect(flow.project.value.entries[0].edited).toBe(true);
  await flow.importSources(id, undefined, ["#TA#first"]);
  expect(decode).toHaveBeenCalledTimes(3);
  expect(flow.project.value.entries).toHaveLength(3);
  expect(flow.project.value.entries[2].source).not.toEqual(source);
  expect(qr(a.id)).toBeFalsy();
});

it("旧斗技画布迁入通用攻略，重开后可同步、追加阵容码并保留手动图层", async () => {
  const draft = parseGuideDraft({
    title: "翻牌速查",
    matchups: [
      {
        condition: "离封",
        base: [{ picks: [["须佐之男"], [], [], [], ["孔雀", "阎魔"]] }],
      },
    ],
    builds: [{ hero: "须佐之男", sets: "网切" }],
  });
  const project = createGuideProject(draft, "builtin-ink");
  const drawing = buildGuideProjectGraph(project);
  const id = store.addGraphTab(drawing, draft.title);
  graph = JSON.parse(JSON.stringify(drawing));
  const manual = {
    ...graph.nodes[0],
    id: "manual",
    properties: { style: DefaultNodeStyle, meta: { name: "手工图层" } },
  };
  graph.nodes.push(manual);
  const customTitle = graph.nodes.find(
    (node) => node.properties.meta?.name === "攻略标题",
  )!;
  customTitle.properties.text!.content = "手改标题";
  store.updateTab(id);
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: draft.title,
    }),
  );
  payload.fileList.find((file: { id: string }) => file.id === id).guideOutput =
    project;
  expect(store.importData(payload)).toBe(true);
  const root = flow.roots.value.find((r) => r.id === id)!;
  expect(root.dojo).toBe(true);
  expect(store.getTab(id)).not.toHaveProperty("guideOutput");
  expect(flow.project.value.guide?.draft).toEqual(draft);
  await editors.open(id, root.entries[1].id);
  expect(editors.selection.value).toMatchObject({
    kind: "dojo",
    focusItem: { kind: "build", index: 0 },
  });
  editors.close();
  expect(root.entries.map((e) => e.role)).toEqual(["battle", "config"]);
  await flow.activate(id, root.entries[1].id);
  const edited = parseGuideDraft(draft);
  edited.builds[0].sets = "破势";
  const previous = flow.project.value;
  flow.saveDojo(previous, {
    ...previous,
    theme: "builtin-moon",
    guide: createGuideProject(edited, "builtin-moon", previous.guide),
  });
  expect(flow.selected.value).toBe(root.entries[1].id);
  expect(JSON.stringify(graph)).toContain("破势");
  expect(JSON.stringify(graph)).not.toContain("网切");
  expect(graph.nodes.some((n) => n.id === "manual")).toBe(true);
  expect(workspaceProject(store.getTab(id)?.teamOutput)?.guide?.draft).toEqual(
    edited,
  );
  expect(store.visibleFiles).toHaveLength(2);
  const before = graph;
  expect(() =>
    appendGuideDraft(flow.project.value, { ...edited, title: "<script>" }),
  ).toThrow();
  expect(graph).toBe(before);
  expect(workspaceProject(store.getTab(id)?.teamOutput)?.guide?.draft).toEqual(
    edited,
  );
  await flow.importSources(id, "battle", ["#TA#mixed"]);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(flow.summary.value?.battles).toHaveLength(2);
  expect(
    graph.nodes.filter((n) => n.id.startsWith("linkedPaper_")),
  ).toHaveLength(1);
  expect(graph.nodes.some((n) => n.id === "manual")).toBe(true);
  expect(graph.nodes.some((n) => n.id.startsWith("guide_"))).toBe(false);
  expect(
    graph.nodes.find((node) => node.properties.meta?.name === "攻略标题")
      ?.properties.text?.content,
  ).toBe("手改标题");
  expect(flow.roots.value.find((r) => r.id === id)?.entries).toHaveLength(3);
  const mixed = JSON.parse(
    JSON.stringify({ ...payload, fileList: store.fileList }),
  );
  expect(store.importData(mixed)).toBe(true);
  expect(flow.project.value.entries).toHaveLength(1);
  expect(flow.project.value.guide?.draft).toEqual(edited);
  expect(flow.summary.value?.battles).toHaveLength(2);
});

it("道馆整份编辑只提交一次，配装失败或旧草稿都不覆盖画布，原码单独失效", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#first", "#TA#second"]);
  flow.configure({ showQr: true });
  const previous = flow.project.value;
  const [a, b] = previous.entries;
  const qr = (id: string) =>
    graph.nodes.find(
      (n) =>
        n.properties.meta?.dojoEntryId === id &&
        n.properties.templateBinding?.kind === "teamQr",
    )?.properties.image?.url;
  expect(qr(a.id)).toBeTruthy();
  expect(qr(b.id)).toBeTruthy();
  await editors.open(id, a.id);
  expect(editors.selection.value).toMatchObject({
    kind: "dojo",
    focusEntryId: a.id,
  });
  expect(
    editors.selection.value?.kind === "dojo" && editors.selection.value.project,
  ).toBe(previous);
  editors.close();
  await editors.open(id);
  expect(editors.selection.value?.kind).toBe("dojo");
  const invalid = newDojoEntry("config", "新配置");
  const before = graph;
  const draftA = createTeamEntryDraft(a);
  draftA.source.formation.teamDescription = "先点左边";
  const edited = applyTeamEntryDraft(a, draftA);
  const draftB = createTeamEntryDraft(b);
  draftB.scene = "突破";
  const note = applyTeamEntryDraft(b, draftB);
  const next = {
    ...previous,
    title: "突破速查",
    entries: [edited, note, invalid],
  };
  editors.applyDojo(next);
  expect(editors.error.value).toContain("新配置");
  expect(editors.selection.value?.kind).toBe("dojo");
  expect(graph).toBe(before);
  expect(flow.project.value).toBe(previous);
  expect(qr(a.id)).toBeTruthy();
  const draftConfig = createTeamEntryDraft(invalid);
  replaceTeamEntryMember(draftConfig.source, 1, 389, true);
  next.entries[2] = applyTeamEntryDraft(invalid, draftConfig);
  editors.applyDojo(next);
  expect(editors.error.value).toBe("");
  expect(editors.selection.value).toBeUndefined();
  expect(flow.summary.value?.matched).toBe(2);
  expect(qr(a.id)).toBeFalsy();
  expect(qr(b.id)).toBeTruthy();
  expect(flow.project.value.entries[1].source).toBe(b.source);
  expect(flow.project.value.entries[2].edited).toBe(true);
  expect(() => flow.saveDojo(previous, previous)).toThrow("已变更");
  expect(flow.project.value.title).toBe("突破速查");
  expect(decode).toHaveBeenCalledTimes(2);
  const payload = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
    }),
  );
  expect(store.importData(payload)).toBe(true);
  expect(flow.project.value.entries.map((e) => e.id)).toEqual(
    next.entries.map((e) => e.id),
  );
  expect(flow.summary.value?.matched).toBe(2);
});

it("阵容码画布追加两份带相同多号机标识的文字草稿，引用各自独立，预设共用", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  await flow.importSources(id, "battle", ["#TA#a"]);
  const buildId = crypto.randomUUID();
  const draft = parseGuideDraft({
    title: "配装速查",
    builds: [{ buildId, hero: "须佐之男", sets: "针女" }],
    matchups: [
      {
        condition: "高速",
        base: [{ picks: [["须佐之男"]], buildRefs: { "1": [buildId] } }],
      },
    ],
  });
  for (const item of [draft, draft]) {
    const old = flow.project.value;
    flow.saveDojo(old, appendGuideDraft(old, item));
  }
  const { guide, entries } = flow.project.value;
  expect(entries).toHaveLength(1);
  expect(guide?.draft.builds).toHaveLength(2);
  const ids = guide!.draft.builds.map((b) => b.buildId);
  expect(new Set(ids).size).toBe(2);
  expect(
    guide!.draft.matchups.map((m) => m.base[0].buildRefs?.[1]?.[0]),
  ).toEqual(ids);
  expect(flow.summary.value?.battles).toHaveLength(3);
  expect(store.visibleFiles).toHaveLength(1);
  flow.configure({ dojoLayout: "pages", theme: "builtin-white" });
  expect(flow.project.value.dojoLayout).toBe("pages");
  expect(
    graph.nodes.filter((n) => n.id.startsWith("linkedPaper_")).length,
  ).toBeGreaterThan(1);
  expect(flow.project.value.guide?.keys).toEqual(guide?.keys);
  expect(decode).toHaveBeenCalledTimes(1);
});

it("同名配装排序同步移动来源标识，重开整份攻略时仍定位拖动的配装", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  const old = flow.project.value;
  const draft = parseGuideDraft({
    matchups: [{ condition: "其他", base: [{ picks: [["须佐之男"]] }] }],
    builds: [
      { hero: "须佐之男", sets: "针女" },
      { hero: "须佐之男", sets: "破势" },
    ],
    onmyoji: [{ name: "晴明", skills: ["星"] }],
  });
  flow.saveDojo(old, appendGuideDraft(old, draft));
  const before = flow.project.value.guide!;
  const [a, b] = before.keys.builds;
  const request = {
    fromRoot: id,
    toRoot: id,
    entryId: b,
    role: "config" as const,
    side: "before" as const,
  };
  await flow.transfer({ ...request, anchorId: before.keys.onmyoji[0] });
  expect(flow.project.value.guide).toBe(before);
  await flow.transfer({ ...request, anchorId: a });
  expect(
    flow.project.value.guide?.draft.builds.map((build) => build.sets),
  ).toEqual(["破势", "针女"]);
  expect(flow.project.value.guide?.keys.builds).toEqual([b, a]);
  expect(before.keys.builds).toEqual([a, b]);
  expect(flow.selected.value).toBe(b);
  await editors.open(id, b);
  expect(editors.selection.value).toMatchObject({
    kind: "dojo",
    focusItem: { kind: "build", index: 0 },
  });
});

it("跨画布双击配置时第一次切换即定位目标，不短暂恢复先前翻牌", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  const old = flow.project.value;
  const next = appendGuideDraft(
    old,
    parseGuideDraft({
      matchups: [{ condition: "其他", base: [{ picks: [["须佐之男"]] }] }],
      builds: [{ hero: "须佐之男", sets: "针女" }],
    }),
  );
  flow.saveDojo(old, next);
  const selected = next.guide!.keys.builds[0];
  await flow.activate(id, next.guide!.keys.matchups[0].id);
  flow.create(false);
  const switching = flow.activate(id, selected);
  expect(store.activeFileId).toBe(id);
  expect(flow.selected.value).toBe(selected);
  await switching;
  expect(flow.selected.value).toBe(selected);
});

it.each([
  ["long", "builtin-moon", true],
  ["long", "builtin-moon", false],
  ["long", "builtin-sakura", true],
  ["pages", "builtin-moon", true],
] as const)(
  "旧攻略 %s %s 首次重排保留手改内容，配置说明只在末尾显示（旧明细 %s）",
  async (dojoLayout, theme, legacyDetails) => {
    const byMatchup = dojoLayout === "long";
    const note =
      "出世螺星熊在这个版本反打非常重要，可以适当赌蛇皮做个命中至少130+的。".repeat(
        3,
      );
    const draft = parseGuideDraft({
      title: "多候选攻略",
      matchups: [
        {
          condition: "内战",
          base: [
            {
              picks: [
                ["须佐之男"],
                [],
                [],
                [],
                ["须佐之男", "孔雀", "鬼吞", "阎魔"],
              ],
              onmyoji: ["晴明"],
            },
          ],
          operations: ["优先控制对面核心"],
        },
      ],
      builds: [
        {
          hero: "须佐之男",
          sets: "针女",
          metric: "伤害",
          main246: ["速", "攻", "暴"],
          requirements: [
            { kind: "hard", value: "速度201+" },
            { kind: "hard", value: "满暴" },
          ],
          notes: [note],
        },
      ],
    });
    const project = {
      ...appendGuideDraft(
        { ...flow.project.value, theme, layout: "dojo", dojoLayout },
        draft,
      ),
      dojoLayout,
    };
    const previous = buildDojoGraph(project, undefined, {
      legacyDetails,
      legacyLongLayout: true,
    }).graph;
    const live = JSON.parse(JSON.stringify(previous)) as GraphDocument;
    const noteNode = live.nodes.find(
      (n) => n.properties.text?.content === "优先控制对面核心",
    )!;
    noteNode.properties.text!.content = "我手改的打法";
    const id = store.addGraphTab(live, draft.title, project);
    const tab = store.getTab(id)!;
    graph = tab.graphRawData as GraphDocument;
    expect(hasLegacyGuideDetails(graph)).toBe(legacyDetails);
    const before = flow.project.value;
    flow.saveDojo(before, { ...before, title: "已修改攻略" });
    const migrated = graph;
    expect(hasLegacyGuideDetails(migrated)).toBe(false);
    const pickLabels = (g: GraphDocument) =>
      g.nodes.filter((n) => n.properties.meta?.name === "候选配装");
    expect(
      pickLabels(previous).some((n) =>
        n.properties.text?.content.includes(note),
      ),
    ).toBe(legacyDetails);
    const summaries = pickLabels(migrated);
    expect(summaries).toHaveLength(byMatchup ? 0 : 2);
    if (byMatchup) {
      expect(migrated.nodes[0].properties.meta?.matchupGuide).toBe(true);
      const sets = migrated.nodes.filter(
        (n) => n.properties.text?.content === "针女",
      );
      expect(sets).toHaveLength(1);
      expect(sets[0].y!).toBeGreaterThan(
        migrated.nodes.find((n) => n.properties.text?.content === "御魂配置")!
          .y!,
      );
    }
    for (const item of summaries) {
      expect(item.properties.text?.content).toMatch(/^针女\n(速度 )?≥201$/);
      expect(item.height).toBeLessThan(100);
    }
    const notes = migrated.nodes.filter((n) =>
      n.properties.text?.content.includes(note),
    );
    expect(notes).toHaveLength(1);
    // Long layouts reserve the portrait/name column; paged notes span the full row.
    expect(notes[0].width!).toBeGreaterThan(
      migrated.nodes[0].width! * (dojoLayout === "long" ? 0.6 : 0.8),
    );
    expect(notes[0].y!).toBeGreaterThan(
      byMatchup
        ? migrated.nodes.find((n) => n.id === noteNode.id)!.y!
        : summaries[1].y!,
    );
    expect(
      migrated.nodes.find((n) => n.id === noteNode.id)?.properties.text
        ?.content,
    ).toBe("我手改的打法");
    expect(migrated.nodes[0].height!).toBeLessThan(previous.nodes[0].height!);
    expect(project.guide!.draft.builds[0].notes).toEqual([note]);
    expect(hasLegacyConfigPages(flow.project.value, migrated)).toBe(false);
    const hidden = buildDojoGraph({ ...project, showSpeed: false }).graph;
    expect(pickLabels(hidden).map((n) => n.properties.text?.content)).toEqual(
      byMatchup ? [] : ["针女", "针女"],
    );
  },
);

it("重排旧的六行文字配装表，与左侧五人组对齐并保持连续编号", () => {
  const project = appendGuideDraft(
    { ...flow.project.value, layout: "dojo", dojoLayout: "pages" },
    parseGuideDraft({
      builds: Array.from({ length: 14 }, (_, i) => ({
        hero: "须佐之男",
        sets: "针女",
        notes: ["序号" + i],
      })),
    }),
  );
  const previous = buildDojoGraph(project, undefined, {
    legacyConfigPages: true,
  }).graph;
  const id = store.addGraphTab(previous, "旧配装表", project);
  const file = store.getTab(id)!;
  graph = file.graphRawData as GraphDocument;
  expect(hasLegacyConfigPages(flow.project.value, graph)).toBe(true);
  flow.configure({ theme: "builtin-ink" });
  const migrated = graph;
  const pages = migrated.nodes.filter((node) =>
    node.id.startsWith("linkedPaper_"),
  );
  const keys = project.guide!.keys.builds;
  expect(pages.map((node) => node.properties.meta?.dojoEntryId)).toEqual([
    keys[0],
    keys[5],
    keys[10],
  ]);
  for (const [i, key] of keys.entries()) {
    const number = migrated.nodes.find(
      (node) => node.id === "dojo_" + key + "_config_member_0_number",
    )!;
    const paper = pages[Math.floor(i / 5)];
    expect(number.properties.text?.content).toBe(String(i + 1));
    expect(Math.abs(number.y! - paper.y!)).toBeLessThan(paper.height! / 2);
  }
  expect(hasLegacyConfigPages(flow.project.value, migrated)).toBe(false);
});

it("攻略只保存一份有序对局与配置，跨来源拖动和不足五人的组在分页、重开后保持一致", async () => {
  const id = store.activeFileId;
  await flow.switchMode(id);
  const reference = crypto.randomUUID();
  const draft = parseGuideDraft({
    title: "混合攻略",
    matchups: [
      {
        condition: "内战",
        base: [
          {
            picks: [["须佐之男", "未收录式神"]],
            buildRefs: { 1: [reference, null] },
          },
        ],
      },
    ],
    builds: Array.from({ length: 7 }, (_, i) => ({
      hero: "须佐之男",
      sets: "套装" + i,
      ...(i === 6 ? { buildId: reference } : {}),
    })),
    onmyoji: [{ name: "晴明", skills: ["星"] }],
  });
  const prev = flow.project.value;
  flow.saveDojo(prev, appendGuideDraft(prev, draft));
  const {
    matchups: [match],
    builds,
  } = flow.project.value.guide!.keys;
  await flow.importSources(id, "battle", ["#TA#battle"]);
  decode.mockResolvedValueOnce({
    ...sample,
    teamName: "配置",
    entities: [{ ...sample.entities[0], yuhunConfigEnabled: true }],
    editableTargets: [
      {
        entityIndex: 1,
        shikigamiId: 389,
        yuhunConfigEnabled: true,
        metricId: 7,
        targetScore: 230,
      },
    ],
  });
  await flow.importSources(id, "config", ["#TA#config"]);
  const battle = flow.project.value.entries.find(
    (e) => e.role === "battle",
  )!.id;
  const config = flow.project.value.entries.find(
    (e) => e.role === "config",
  )!.id;
  const move = (entryId: string, anchorId: string, role: "config" | "battle") =>
    flow.transfer({
      fromRoot: id,
      toRoot: id,
      entryId,
      anchorId,
      role,
      side: "before",
      buildGroup: role === "config",
    });
  expect(flow.summary.value?.battles.map((g) => g.entryId)).toEqual([
    match.id,
    battle,
  ]);
  await move(battle, match.id, "battle");
  await move(builds[5], builds[0], "config");
  await move(config, builds[0], "config");
  flow.configure({ dojoLayout: "pages" });
  const order = [...builds.slice(5), config, ...builds.slice(0, 5)];
  function verify() {
    const output = store.getTab(id)!.teamOutput!;
    if (output.version !== 3) throw Error("攻略应保存为 v3");
    expect(output).not.toHaveProperty("entries");
    expect(output).not.toHaveProperty("guide");
    expect(output).not.toHaveProperty("order");
    expect(output.matchups.map((m) => m.id)).toEqual([battle, match.id]);
    expect(output.matchups[1].lineups[0].picks[0]).toEqual([
      { name: "须佐之男", id: 389, buildId: reference },
      { name: "未收录式神" },
    ]);
    expect(output.matchups[0].lineups[0].picks[0][0].id).toBe(389);
    expect(output.configs.map((g) => g.members.length)).toEqual([2, 1, 5]);
    expect(output.configs[1].members[0].build?.targetScore).toBe(230);
    expect(output.configs[0].members[1].build?.id).toBe(reference);
    expect(flow.summary.value?.configs.map((g) => g.entryId)).toEqual(order);
    expect(
      flow.roots.value
        .find((r) => r.id === id)!
        .entries.filter(
          (e) => e.role === "config" && e.focusItem?.kind !== "onmyoji",
        )
        .map((e) => e.id),
    ).toEqual(order);
    expect(flow.summary.value?.battles[1].members[0].sets).toBe("套装6");
    expect(
      graph.nodes
        .filter(
          (n) =>
            n.id.startsWith("linkedPaper_dojo_") &&
            order.includes(n.properties.meta?.dojoEntryId ?? ""),
        )
        .map((n) => n.properties.meta?.dojoEntryId),
    ).toEqual([builds[5], config, builds[0]]);
  }
  verify();
  const saved = JSON.parse(
    JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: store.fileList,
      activeFileId: id,
      activeFile: store.getTab(id)?.name,
    }),
  );
  expect(JSON.stringify(saved)).not.toContain("#TA#");
  expect(store.importData(saved)).toBe(true);
  verify();
  await move(match.id, battle, "battle");
  await move(builds[0], config, "config");
  expect(flow.summary.value?.battles.map((g) => g.entryId)).toEqual([
    match.id,
    battle,
  ]);
  expect(flow.summary.value?.configs.map((g) => g.entryId)).toEqual([
    ...builds.slice(5),
    ...builds.slice(0, 5),
    config,
  ]);
  expect(hasLegacyConfigPages(flow.project.value, graph)).toBe(false);
  await move(config, builds[5], "config");
  expect(flow.summary.value?.configs[0].entryId).toBe(config);
  await flow.transfer({
    fromRoot: id,
    toRoot: id,
    entryId: config,
    role: "config",
  });
  expect(flow.summary.value?.configs[order.length - 1]?.entryId).toBe(config);
});

it("旧版变阵图在迁移后先保存再打开，仍能安全替换原来的变阵说明", async () => {
  const guide = createGuideProject(
    parseGuideDraft({
      title: "旧攻略",
      matchups: [
        {
          condition: "内战",
          base: [{ picks: [["须佐之男"]] }],
          changes: [{ when: "抢速", pickOverrides: { 2: ["阎魔"] } }],
        },
      ],
    }),
    "builtin-ink",
  );
  const drawing = buildGuideProjectGraph(guide);
  const id = store.addGraphTab(drawing, "旧攻略");
  graph = JSON.parse(JSON.stringify(drawing));
  store.updateTab(id);
  const payload = () =>
    JSON.parse(
      JSON.stringify({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        fileList: store.fileList,
        activeFileId: id,
        activeFile: "旧攻略",
      }),
    );
  const legacy = payload();
  legacy.fileList.find((file: { id: string }) => file.id === id).guideOutput =
    guide;
  expect(store.importData(legacy)).toBe(true);
  expect(store.importData(payload())).toBe(true);
  expect(flow.project.value.guide?.draft.matchups[0].base).toHaveLength(2);
  const previous = flow.project.value;
  flow.saveDojo(previous, { ...previous, title: "新攻略" });
  expect(graph.nodes.some((node) => node.id.startsWith("guide_"))).toBe(false);
  const output = store.getTab(id)!.teamOutput!;
  expect(output).not.toHaveProperty("importInfo.legacyNotes");
  expect(output).toHaveProperty("matchups.0.lineups.1.label", "抢速");
});
