import { describe, it, expect, beforeEach, vi } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import * as ts from "typescript";
import { useFilesStore } from "../ts/useStore";
import useStoreSourceCode from "../ts/useStore.ts?raw";
import { emptyDojo } from "../utils/dojoProject";

const logicFlowMocks = vi.hoisted(() => ({
  getGraphRawData: vi.fn(() => ({
    nodes: [{ id: "lf-node", type: "rect", x: 100, y: 100 }],
    edges: [],
  })),
  getTransform: vi.fn(() => ({
    SCALE_X: 1,
    SCALE_Y: 1,
    TRANSLATE_X: 0,
    TRANSLATE_Y: 0,
  })),
  getNodeModelById: vi.fn(() => ({ zIndex: 1 })),
}));
const logicFlowScopeMock = vi.hoisted(() => Symbol("test-logic-flow-scope"));

const createSampleRootDocument = () => ({
  schemaVersion: "1.0.0",
  fileList: [
    {
      id: "file-1",
      name: "File 1",
      label: "File 1",
      visible: true,
      type: "FLOW",
      graphRawData: {
        nodes: [{ id: "source-node", type: "rect", x: 10, y: 10 }],
        edges: [],
      },
    },
    {
      id: "file-2",
      name: "File 2",
      label: "File 2",
      visible: true,
      type: "FLOW",
      graphRawData: {
        nodes: [{ id: "target-node", type: "rect", x: 20, y: 20 }],
        edges: [],
      },
    },
  ],
  activeFileId: "file-1",
  activeFile: "File 1",
});

const parseUseStoreSource = () => {
  return ts.createSourceFile(
    "useStore.ts",
    useStoreSourceCode,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
};

const getEnclosingFunctionName = (node: ts.Node): string | null => {
  let current: ts.Node | undefined = node;
  while (current) {
    if (ts.isFunctionDeclaration(current) && current.name) {
      return current.name.text;
    }
    if (
      ts.isMethodDeclaration(current) &&
      current.name &&
      ts.isIdentifier(current.name)
    ) {
      return current.name.text;
    }
    if (ts.isArrowFunction(current) || ts.isFunctionExpression(current)) {
      const parent = current.parent;
      if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
        return parent.name.text;
      }
      if (ts.isPropertyAssignment(parent)) {
        const name = parent.name;
        if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
          return name.text;
        }
      }
    }
    current = current.parent;
  }
  return null;
};

const collectStateValueWriteFunctions = (
  sourceFile: ts.SourceFile,
  stateIdentifier: string,
) => {
  const functions = new Set<string>();
  const visit = (node: ts.Node) => {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.name.text === "value" &&
      ts.isIdentifier(node.left.expression) &&
      node.left.expression.text === stateIdentifier
    ) {
      const functionName = getEnclosingFunctionName(node);
      if (functionName) {
        functions.add(functionName);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return functions;
};

const collectActiveFileIdWriteFunctions = (sourceFile: ts.SourceFile) => {
  return collectStateValueWriteFunctions(sourceFile, "activeFileId");
};

const collectFileListWriteFunctions = (sourceFile: ts.SourceFile) => {
  return collectStateValueWriteFunctions(sourceFile, "fileList");
};

const collectCallers = (sourceFile: ts.SourceFile, calleeName: string) => {
  const callers = new Set<string>();
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === calleeName
    ) {
      const functionName = getEnclosingFunctionName(node);
      if (functionName) {
        callers.add(functionName);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return callers;
};

const hasGlobalLocalStorageClearCall = (sourceFile: ts.SourceFile) => {
  let found = false;
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "localStorage" &&
      node.expression.name.text === "clear"
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
};

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(global, "localStorage", { value: localStorageMock });

// Mock ElMessageBox 和 useGlobalMessage
vi.mock("element-plus", () => ({
  ElMessageBox: {
    confirm: vi.fn(),
  },
}));

vi.mock("../ts/useGlobalMessage", () => ({
  useGlobalMessage: () => ({
    showMessage: vi.fn(),
  }),
}));

vi.mock("../ts/useLogicFlow", () => ({
  getLogicFlowInstance: vi.fn(() => ({
    getGraphRawData: logicFlowMocks.getGraphRawData,
    getTransform: logicFlowMocks.getTransform,
    getNodeModelById: logicFlowMocks.getNodeModelById,
  })),
  useLogicFlowScope: vi.fn(() => logicFlowScopeMock),
}));

describe("useFilesStore 数据操作测试", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorageMock.clear();
    logicFlowMocks.getGraphRawData.mockClear();
    logicFlowMocks.getTransform.mockClear();
    logicFlowMocks.getNodeModelById.mockClear();
  });

  it("应该初始化默认文件列表", () => {
    const store = useFilesStore();
    store.initializeWithPrompt();

    expect(store.fileList.length).toBeGreaterThan(0);
    expect(store.fileList[0].name).toBe("画布 1");
    expect(store.fileList[0].type).toBe("FLOW");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("initializeWithPrompt 从 localStorage 恢复时不应触发 LogicFlow 数据回写", () => {
    localStorageMock.setItem(
      "filesStore",
      JSON.stringify(createSampleRootDocument()),
    );
    const store = useFilesStore();

    store.initializeWithPrompt();

    expect(store.fileList.length).toBe(2);
    expect(store.activeFileId).toBe("file-1");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("initializeWithPrompt 恢复时应按 activeFile(name) 回退活动文件且不触发 LogicFlow 回写", () => {
    localStorageMock.setItem(
      "filesStore",
      JSON.stringify({
        ...createSampleRootDocument(),
        activeFileId: "missing-file",
        activeFile: "File 2",
      }),
    );
    const store = useFilesStore();

    store.initializeWithPrompt();

    expect(store.activeFileId).toBe("file-2");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("initializeWithPrompt 恢复时当 activeFileId/activeFile 都无效应回退首文件且不触发 LogicFlow 回写", () => {
    localStorageMock.setItem(
      "filesStore",
      JSON.stringify({
        ...createSampleRootDocument(),
        activeFileId: "missing-file",
        activeFile: "Missing File",
      }),
    );
    const store = useFilesStore();

    store.initializeWithPrompt();

    expect(store.activeFileId).toBe("file-1");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("添加新文件应该增加文件列表长度", async () => {
    const store = useFilesStore();
    store.initializeWithPrompt();

    const initialLength = store.fileList.length;
    store.addTab();

    // 等待 requestAnimationFrame 完成
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(store.fileList.length).toBe(initialLength + 1);
    expect(store.fileList[store.fileList.length - 1].name).toBe("画布 2");
  });

  it("普通画布和道馆使用同一套可用编号，显式命名的模板副本保留名称", async () => {
    const store = useFilesStore();
    store.initializeWithPrompt();
    const blank = { nodes: [], edges: [] };

    const dojoId = store.addGraphTab(blank, undefined, emptyDojo());
    const templateId = store.addGraphTab(blank, "画布 3");
    store.addTab();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(store.getTab(dojoId)?.name).toBe("画布 2");
    expect(store.getTab()?.name).toBe("画布 4");
    store.nameFromFirstTeam(templateId, "阵容标题");
    expect(store.getTab(templateId)?.name).toBe("画布 3");
  });

  it.each(["File 1", "画布 1", "道馆 1"])(
    "保留旧空白文件名 %s，直到首次导入阵容",
    (name) => {
      const store = useFilesStore();
      const root = createSampleRootDocument();
      const file = {
        ...root.fileList[0],
        name,
        label: name,
        graphRawData: { nodes: [], edges: [] },
      };
      store.importData({ ...root, fileList: [file], activeFile: name });

      expect(store.getTab()?.name).toBe(name);
      store.nameFromFirstTeam(file.id, "  阵容标题  ");

      expect(store.getTab()).toMatchObject({
        name: "阵容标题",
        label: "阵容标题",
      });
      expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
    },
  );

  it("保留旧有内容的名称及其他类型文件的名称", () => {
    const store = useFilesStore();
    const root = createSampleRootDocument();
    root.fileList[1].type = "OTHER";
    root.fileList[1].graphRawData.nodes = [];
    store.importData(root);

    store.nameFromFirstTeam("file-1", "阵容标题");
    store.nameFromFirstTeam("file-2", "阵容标题");

    expect(store.fileList.map(({ name }) => name)).toEqual([
      "File 1",
      "File 2",
    ]);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it.each(["手动改名", "首次导入命名"])(
    "%s使用默认格式时也应在重开后保留命名",
    (method) => {
      vi.useFakeTimers();
      try {
        const store = useFilesStore();
        store.initializeWithPrompt();
        const id = store.activeFileId;
        const name = "画布 5";
        logicFlowMocks.getGraphRawData.mockReturnValueOnce({
          nodes: [],
          edges: [],
        });
        if (method === "手动改名") {
          store.renameFile(id, name);
        } else {
          store.nameFromFirstTeam(id, " ");
          store.nameFromFirstTeam(id, name);
          store.nameFromFirstTeam(id, "第二支阵容");
          expect(store.getTab()?.name).toBe(name);
          expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
          store.updateTab(id);
        }
        vi.advanceTimersByTime(1100);

        setActivePinia(createPinia());
        const reopened = useFilesStore();
        reopened.initializeWithPrompt();
        reopened.nameFromFirstTeam(id, "第二支阵容");

        expect(reopened.getTab()).toMatchObject({
          name,
          label: name,
          graphRawData: { nodes: [], edges: [] },
        });
        expect(logicFlowMocks.getGraphRawData).toHaveBeenCalledOnce();
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("删除文件应该减少文件列表长度", async () => {
    const store = useFilesStore();
    store.initializeWithPrompt();
    store.addTab();

    // 等待添加完成
    await new Promise((resolve) => setTimeout(resolve, 50));

    const initialLength = store.fileList.length;
    const fileToDelete = store.fileList[0];

    store.removeTab(fileToDelete.id);

    expect(store.fileList.length).toBe(initialLength - 1);
  });

  it("切换活动文件应该更新 activeFileId", async () => {
    const store = useFilesStore();
    store.initializeWithPrompt();
    store.addTab();

    // 等待添加完成
    await new Promise((resolve) => setTimeout(resolve, 50));

    const secondFile = store.fileList[1];
    store.setActiveFile(secondFile.id);

    expect(store.activeFileId).toBe(secondFile.id);
  });

  it("addTab 切换活动文件时应仅保存一次来源文件且不串写新文件 graphRawData", async () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    store.addTab();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const newActiveFile = store.fileList[store.fileList.length - 1];
    const sourceAfter = store.getTab("file-1")?.graphRawData;

    expect(store.activeFileId).toBe(newActiveFile.id);
    expect(sourceAfter).toMatchObject({
      nodes: [{ id: "lf-node", type: "rect", x: 100, y: 100, zIndex: 1 }],
      edges: [],
    });
    expect(newActiveFile.graphRawData).toEqual({
      nodes: [],
      edges: [],
    });
    expect(logicFlowMocks.getGraphRawData).toHaveBeenCalledTimes(1);
  });

  it("切换活动文件时应只保存一次来源文件且不串写目标文件", () => {
    const store = useFilesStore();

    store.importData(createSampleRootDocument());

    const targetBefore = JSON.parse(
      JSON.stringify(store.getTab("file-2")?.graphRawData),
    );
    store.setActiveFile("file-2");
    const sourceAfter = store.getTab("file-1")?.graphRawData;
    const targetAfter = store.getTab("file-2")?.graphRawData;

    expect(store.activeFileId).toBe("file-2");
    expect(sourceAfter).toMatchObject({
      nodes: [{ id: "lf-node", type: "rect", x: 100, y: 100, zIndex: 1 }],
      edges: [],
    });
    expect(targetAfter).toEqual(targetBefore);
    expect(logicFlowMocks.getGraphRawData).toHaveBeenCalledTimes(1);
  });

  it("切换到当前活动文件时不应触发重复保存", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    store.setActiveFile("file-1");

    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("对非活动文件 setVisible 不应串写目标文件 graphRawData", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    const targetBefore = JSON.parse(
      JSON.stringify(store.getTab("file-2")?.graphRawData),
    );
    store.setVisible("file-2", false);
    const targetAfter = store.getTab("file-2")?.graphRawData;

    expect(targetAfter).toEqual(targetBefore);
    expect(store.getTab("file-2")?.visible).toBe(false);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("隐藏活动文件后应保持保存来源明确且不串写新活动文件 graphRawData", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    const fallbackBefore = JSON.parse(
      JSON.stringify(store.getTab("file-2")?.graphRawData),
    );
    store.setVisible("file-1", false);
    const hiddenFile = store.getTab("file-1");
    const fallbackAfter = store.getTab("file-2")?.graphRawData;

    expect(store.activeFileId).toBe("file-2");
    expect(hiddenFile?.visible).toBe(false);
    expect(fallbackAfter).toEqual(fallbackBefore);
    expect(hiddenFile?.graphRawData).toMatchObject({
      nodes: [{ id: "lf-node", type: "rect", x: 100, y: 100, zIndex: 1 }],
      edges: [],
    });
    expect(logicFlowMocks.getGraphRawData).toHaveBeenCalledTimes(1);
  });

  it("removeTab 删除活动文件触发切换时不应重复保存或串写目标文件", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    const fallbackBefore = JSON.parse(
      JSON.stringify(store.getTab("file-2")?.graphRawData),
    );
    store.removeTab("file-1");
    const fallbackAfter = store.getTab("file-2")?.graphRawData;

    expect(store.activeFileId).toBe("file-2");
    expect(store.getTab("file-1")).toBeUndefined();
    expect(fallbackAfter).toEqual(fallbackBefore);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("对非活动文件 renameFile 不应串写目标文件 graphRawData", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    const targetBefore = JSON.parse(
      JSON.stringify(store.getTab("file-2")?.graphRawData),
    );
    store.renameFile("file-2", "Renamed File");
    const targetAfter = store.getTab("file-2")?.graphRawData;

    expect(targetAfter).toEqual(targetBefore);
    expect(store.getTab("file-2")?.name).toBe("Renamed File");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("对非活动文件 deleteFile 不应触发画布同步串写", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    const activeBefore = JSON.parse(
      JSON.stringify(store.getTab("file-1")?.graphRawData),
    );
    store.deleteFile("file-2");
    const activeAfter = store.getTab("file-1")?.graphRawData;

    expect(store.getTab("file-2")).toBeUndefined();
    expect(activeAfter).toEqual(activeBefore);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("deleteFile 删除活动文件触发切换时不应将当前画布数据串写到新活动文件", () => {
    const store = useFilesStore();
    store.importData(createSampleRootDocument());

    const fallbackBefore = JSON.parse(
      JSON.stringify(store.getTab("file-2")?.graphRawData),
    );
    store.deleteFile("file-1");
    const fallbackAfter = store.getTab("file-2")?.graphRawData;

    expect(store.getTab("file-1")).toBeUndefined();
    expect(store.activeFileId).toBe("file-2");
    expect(fallbackAfter).toEqual(fallbackBefore);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("visibleFiles 应该只返回可见文件", async () => {
    const store = useFilesStore();
    store.initializeWithPrompt();
    store.addTab();

    // 等待添加完成
    await new Promise((resolve) => setTimeout(resolve, 50));

    // 隐藏第一个文件
    store.fileList[0].visible = false;

    expect(store.visibleFiles.length).toBe(store.fileList.length - 1);
    expect(store.visibleFiles.every((f) => f.visible)).toBe(true);
  });

  it("导入数据应该正确恢复文件列表", () => {
    const store = useFilesStore();

    const mockData = {
      schemaVersion: "1.0.0",
      fileList: [
        {
          id: "test-1",
          name: "Test File",
          label: "Test File",
          visible: true,
          type: "FLOW",
          graphRawData: { nodes: [], edges: [] },
        },
      ],
      activeFileId: "test-1",
      activeFile: "Test File",
    };

    store.importData(mockData);

    expect(store.fileList.length).toBe(1);
    expect(store.fileList[0].name).toBe("Test File");
    expect(store.activeFileId).toBe("test-1");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("importData 遇到 schema 校验失败时不应污染当前状态", () => {
    const store = useFilesStore();
    store.initializeWithPrompt();

    const beforeList = JSON.parse(JSON.stringify(store.fileList));
    const beforeActiveFileId = store.activeFileId;

    store.importData({
      schemaVersion: "2.0.0",
      fileList: [
        {
          id: "broken",
          label: "Broken",
          name: "Broken",
          visible: true,
          type: "FLOW",
          graphRawData: {},
          transform: {
            SCALE_X: 1,
            SCALE_Y: 1,
            TRANSLATE_X: 0,
            TRANSLATE_Y: 0,
          },
        },
      ],
      activeFile: "Missing File",
      activeFileId: "missing-id",
    });

    expect(store.fileList).toEqual(beforeList);
    expect(store.activeFileId).toBe(beforeActiveFileId);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("importData 对已带 schemaVersion 的数据也应兼容 meta.z -> zIndex", () => {
    const store = useFilesStore();

    store.importData({
      schemaVersion: "1.0.0",
      fileList: [
        {
          id: "test-1",
          name: "Test File",
          label: "Test File",
          visible: true,
          type: "FLOW",
          graphRawData: {
            nodes: [
              {
                id: "legacy-node",
                type: "rect",
                properties: {
                  style: { width: 100, height: 100 },
                  meta: { z: 9, locked: true },
                },
              },
            ],
            edges: [],
          },
        },
      ],
      activeFileId: "test-1",
      activeFile: "Test File",
    });

    const node = (store.fileList[0].graphRawData as any).nodes[0];
    expect(node.zIndex).toBe(9);
    expect(node.properties.meta.z).toBeUndefined();
    expect(node.properties.meta.locked).toBe(true);
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("importData 恢复时应按 activeFile(name) 回退活动文件且不触发 LogicFlow 回写", () => {
    const store = useFilesStore();
    const mockData = {
      ...createSampleRootDocument(),
      activeFileId: "missing-file",
      activeFile: "File 2",
    };

    store.importData(mockData);

    expect(store.activeFileId).toBe("file-2");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("重置工作区应该恢复到默认状态", async () => {
    const store = useFilesStore();
    store.initializeWithPrompt();
    store.addTab();
    store.addTab();

    // 等待添加完成
    await new Promise((resolve) => setTimeout(resolve, 100));

    logicFlowMocks.getGraphRawData.mockClear();
    store.resetWorkspace();

    expect(store.fileList.length).toBe(1);
    expect(store.fileList[0].name).toBe("画布 1");
    expect(logicFlowMocks.getGraphRawData).not.toHaveBeenCalled();
  });

  it("activeFileId 写入边界应仅允许 bootstrap 与 switch 入口（结构性防回归）", () => {
    const sourceFile = parseUseStoreSource();
    const writeFunctions = [
      ...collectActiveFileIdWriteFunctions(sourceFile),
    ].sort();

    expect(writeFunctions).toEqual([
      "setActiveFileForBootstrap",
      "switchActiveFile",
    ]);
  });

  it("fileList 写入边界应仅允许导入/初始化/重置入口（结构性防回归）", () => {
    const sourceFile = parseUseStoreSource();
    const writeFunctions = [
      ...collectFileListWriteFunctions(sourceFile),
    ].sort();

    expect(writeFunctions).toEqual([
      "importData",
      "initializeWithPrompt",
      "resetWorkspace",
    ]);
  });

  it("keeps the last saved workspace when a large poster exceeds quota", () => {
    vi.useFakeTimers();
    const saved = JSON.stringify(createSampleRootDocument());
    localStorageMock.setItem("filesStore", saved);
    const write = vi
      .spyOn(localStorageMock, "setItem")
      .mockImplementation(() => {
        throw new DOMException("quota", "QuotaExceededError");
      });
    try {
      const store = useFilesStore();
      store.initializeWithPrompt();
      store.updateTab();
      vi.advanceTimersByTime(1100);
      expect(write).toHaveBeenCalledOnce();
      expect(localStorageMock.getItem("filesStore")).toBe(saved);
    } finally {
      write.mockRestore();
      vi.useRealTimers();
    }
  });

  it("localStorage 异常分支不应调用全局 clear（结构性防回归）", () => {
    const sourceFile = parseUseStoreSource();
    const namespaceClearCallers = collectCallers(
      sourceFile,
      "clearFilesStoreLocalStorage",
    );

    expect(hasGlobalLocalStorageClearCall(sourceFile)).toBe(false);
    expect(namespaceClearCallers.has("saveStateToLocalStorage")).toBe(false);
  });

  it("运行时切换入口应通过统一入口 switchActiveFile（结构性防回归）", () => {
    const sourceFile = parseUseStoreSource();
    const switchCallers = collectCallers(sourceFile, "switchActiveFile");
    const removeTabCallers = collectCallers(sourceFile, "removeTab");
    const writeFunctions = collectActiveFileIdWriteFunctions(sourceFile);

    expect(switchCallers.has("setActiveFile")).toBe(true);
    expect(switchCallers.has("addTab")).toBe(true);
    expect(switchCallers.has("removeTab")).toBe(true);
    expect(switchCallers.has("setVisible")).toBe(true);
    expect(removeTabCallers.has("deleteFile")).toBe(true);

    expect(writeFunctions.has("setActiveFile")).toBe(false);
    expect(writeFunctions.has("addTab")).toBe(false);
    expect(writeFunctions.has("removeTab")).toBe(false);
    expect(writeFunctions.has("setVisible")).toBe(false);
    expect(writeFunctions.has("deleteFile")).toBe(false);
  });

  it("运行时入口不应直接写 fileList.value（结构性防回归）", () => {
    const sourceFile = parseUseStoreSource();
    const writeFunctions = collectFileListWriteFunctions(sourceFile);

    expect(writeFunctions.has("setActiveFile")).toBe(false);
    expect(writeFunctions.has("addTab")).toBe(false);
    expect(writeFunctions.has("removeTab")).toBe(false);
    expect(writeFunctions.has("setVisible")).toBe(false);
    expect(writeFunctions.has("deleteFile")).toBe(false);
    expect(writeFunctions.has("renameFile")).toBe(false);
  });
});
