import { computed, ref } from "vue";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import {
  normalizeNodeStyle,
  normalizePropertiesWithStyle,
} from "@/ts/nodeStyle";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type {
  TeamTemplate,
  TemplateBinding,
  TemplateMemberLayout,
  TemplateRepeatRule,
} from "@/types/teamTemplate";
import {
  createBuiltinTeamTemplates,
  DEFAULT_TEAM_TEMPLATE_ID,
  isBuiltinTeamTemplate,
} from "@/configs/teamTemplates";
import {
  captureTeamTemplate,
  cloneTemplateValue,
  createTemplateId,
  inferRepeatRules,
  inferTemplateBindings,
  instantiateTeamTemplate,
  remapTemplateGraph,
  ensureTemplateValidationGroups,
  validateTemplateGraph,
} from "@/utils/teamTemplate";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import { projectTeamCodeImportSource } from "@/utils/teamCodeService";
import {
  createTeamTemplateBundle,
  mergeTeamTemplateImport,
  readTeamTemplateLibrary,
  writeTeamTemplateLibrary,
  type TeamTemplateLibrary,
} from "@/utils/teamTemplateStorage";

interface TemplateStore {
  activeFileId: string;
  getTab: (id?: string) => { name?: string; graphRawData?: object } | undefined;
  addGraphTab: (graph: object, name: string) => string;
}
interface Options {
  logicFlowScope: LogicFlowScope;
  filesStore: TemplateStore;
  showMessage: (type: "success" | "warning" | "error", message: string) => void;
  refreshLogicFlowCanvas: () => void;
  formationValidation: () => boolean;
}

export function useTeamTemplates(options: Options) {
  const builtins = computed(createBuiltinTeamTemplates);
  const library = ref<TeamTemplateLibrary>({
    templates: [],
    defaultId: DEFAULT_TEAM_TEMPLATE_ID,
  });
  const selectedId = ref(DEFAULT_TEAM_TEMPLATE_ID);
  const managerVisible = ref(false);
  const captureVisible = ref(false);
  const managerId = ref(DEFAULT_TEAM_TEMPLATE_ID);
  const draftName = ref("");
  const draftGraph = ref<GraphDocument>({ nodes: [], edges: [] });
  const selectedDraftNodeId = ref("");
  const selectedDraftNode = computed<GraphNode | undefined>(() =>
    draftGraph.value.nodes.find(
      (node) => node.id === selectedDraftNodeId.value,
    ),
  );
  const draftMemberLayout = ref<TemplateMemberLayout>({ mode: "expanded" });
  const draftRules = ref<TemplateRepeatRule[]>([]);
  const overwriteId = ref("");
  const saveAsCopy = ref(false);
  const editSources = new Map<string, string>();
  const templates = computed(() => [
    ...builtins.value,
    ...library.value.templates,
  ]);
  const selectedTemplate = computed(() =>
    templates.value.find((item) => item.id === selectedId.value),
  );
  const managedTemplate = computed(() =>
    templates.value.find((item) => item.id === managerId.value),
  );
  const report = (error: unknown) =>
    options.showMessage(
      "error",
      error instanceof Error ? error.message : "模板操作失败",
    );
  const reload = () => {
    try {
      library.value = readTeamTemplateLibrary();
    } catch (error) {
      report(error);
    }
  };
  reload();
  selectedId.value = library.value.defaultId;
  const commit = (next: TeamTemplateLibrary) => {
    writeTeamTemplateLibrary(next);
    library.value = next;
  };
  const attempt = (fn: () => void) => {
    try {
      fn();
    } catch (error) {
      report(error);
    }
  };
  const openManager = () => {
    reload();
    managerId.value =
      selectedId.value || library.value.defaultId || DEFAULT_TEAM_TEMPLATE_ID;
    managerVisible.value = true;
  };
  const setDefault = (id: string) =>
    attempt(() => {
      const latest = readTeamTemplateLibrary();
      commit({ ...latest, defaultId: id });
      selectedId.value = id;
      options.showMessage("success", "已设为默认导入模板");
    });
  const chooseForImport = (id: string) => setDefault(id);
  const saveToLibrary = (template: TeamTemplate) => {
    const latest = readTeamTemplateLibrary();
    const index = latest.templates.findIndex((item) => item.id === template.id);
    if (index < 0) latest.templates.push(template);
    else latest.templates[index] = template;
    commit(latest);
  };
  const cloneManaged = () =>
    attempt(() => {
      const template = cloneTemplateValue(managedTemplate.value!);
      template.id = createTemplateId();
      template.name += "（副本）";
      saveToLibrary(template);
      managerId.value = template.id;
    });
  const renameManaged = (name: string) =>
    attempt(() => {
      if (
        !managedTemplate.value ||
        isBuiltinTeamTemplate(managedTemplate.value.id)
      )
        return;
      saveToLibrary(
        captureTeamTemplate(
          name,
          managedTemplate.value.graph,
          managedTemplate.value.repeatRules,
          managedTemplate.value.id,
          managedTemplate.value.memberLayout,
        ),
      );
    });
  const deleteManaged = () =>
    attempt(() => {
      const id = managerId.value;
      if (isBuiltinTeamTemplate(id)) return;
      const latest = readTeamTemplateLibrary();
      commit({
        templates: latest.templates.filter((item) => item.id !== id),
        defaultId:
          latest.defaultId === id ? DEFAULT_TEAM_TEMPLATE_ID : latest.defaultId,
      });
      if (selectedId.value === id) selectedId.value = DEFAULT_TEAM_TEMPLATE_ID;
      managerId.value = DEFAULT_TEAM_TEMPLATE_ID;
    });
  const editManaged = () =>
    attempt(() => {
      const template = managedTemplate.value;
      if (!template) return;
      const fileId = options.filesStore.addGraphTab(
        remapTemplateGraph(template.graph),
        `${template.name} · 模板编辑`,
      );
      editSources.set(fileId, template.id);
      managerVisible.value = false;
      options.refreshLogicFlowCanvas();
    });
  const openCapture = () =>
    attempt(() => {
      const lf = getLogicFlowInstance(options.logicFlowScope);
      if (!lf) throw new Error("画布尚未就绪");
      const raw = cloneTemplateValue(lf.getGraphRawData()) as GraphDocument;
      if (!raw.nodes.length) throw new Error("请先在画布中完成一套阵容设计");
      raw.nodes.forEach((node) => {
        node.properties = normalizePropertiesWithStyle(node.properties);
        node.zIndex = lf.getNodeModelById(node.id)?.zIndex ?? node.zIndex;
      });
      draftGraph.value = inferTemplateBindings(raw);
      draftRules.value = inferRepeatRules(draftGraph.value);
      // The authoring tree starts at “阴阳师图标”, so its first canvas
      // selection must point at that same data field. Selecting the first
      // graph node made a background or other fixed decoration appear to be
      // the onmyoji icon, which in turn exposed the wrong scope editor.
      selectedDraftNodeId.value =
        draftGraph.value.nodes.find((node) => {
          const binding = node.properties.templateBinding;
          return (
            binding?.kind === "asset" &&
            binding.slot === 0 &&
            binding.role === "main" &&
            binding.index === 0
          );
        })?.id ||
        draftGraph.value.nodes.find(
          (node) =>
            node.type === "assetSelector" && !node.properties.templateBinding,
        )?.id ||
        draftGraph.value.nodes[0]?.id ||
        "";
      const sourceId = editSources.get(options.filesStore.activeFileId) || "";
      const sourceLayout = templates.value.find(
        (item) => item.id === sourceId,
      )?.memberLayout;
      if (sourceLayout?.mode === "repeat") {
        const prototype = draftGraph.value.nodes.find((node) => {
          const binding = node.properties.templateBinding;
          return (
            node.type === "dynamic-group" &&
            binding?.kind === "member" &&
            binding.slot === 1
          );
        });
        draftMemberLayout.value = {
          ...sourceLayout,
          prototypeGroupId: prototype?.id || sourceLayout.prototypeGroupId,
        };
      } else draftMemberLayout.value = { mode: "expanded" };
      overwriteId.value = isBuiltinTeamTemplate(sourceId) ? "" : sourceId;
      saveAsCopy.value = !overwriteId.value;
      draftName.value =
        templates.value.find((item) => item.id === sourceId)?.name ||
        options.filesStore.getTab()?.name ||
        "我的阵容模板";
      captureVisible.value = true;
    });
  const updateBinding = (nodeId: string, b: TemplateBinding | undefined) => {
    const node = draftGraph.value.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    const nextBinding: TemplateBinding = b || { kind: "hidden" };
    const previousOwnerId = node.properties.meta?.assetNameOwnerId;
    if (
      previousOwnerId &&
      (b?.kind !== "assetName" || b.ownerId !== previousOwnerId)
    ) {
      const previousOwner = draftGraph.value.nodes.find(
        (item) => item.id === previousOwnerId,
      );
      if (previousOwner?.properties.assetName?.labelNodeId === nodeId)
        previousOwner.properties.assetName = {
          ...previousOwner.properties.assetName,
          visible: false,
          labelNodeId: null,
        };
      delete node.properties.meta.assetNameOwnerId;
    }
    node.properties.templateBinding = nextBinding;
    if (nextBinding.kind === "asset") {
      node.properties.templateScope = {
        kind: "resource",
        slot: nextBinding.slot,
        role: nextBinding.role,
        index: nextBinding.index,
      };
    } else if (nextBinding.kind === "member") {
      node.properties.templateScope = {
        kind: "member",
        slot: nextBinding.slot,
      };
    } else if (nextBinding.kind === "team" || nextBinding.kind === "text") {
      node.properties.templateScope = { kind: "team" };
    } else if (nextBinding.kind === "assetName") {
      const ownerBinding = draftGraph.value.nodes.find(
        (item) => item.id === nextBinding.ownerId,
      )?.properties.templateBinding;
      if (ownerBinding?.kind === "asset")
        node.properties.templateScope = {
          kind: "resource",
          slot: ownerBinding.slot,
          role: ownerBinding.role,
          index: ownerBinding.index,
        };
    } else {
      delete node.properties.templateScope;
    }
    if (nextBinding.kind === "asset" && node.type === "assetSelector") {
      for (const label of draftGraph.value.nodes) {
        const labelBinding = label.properties.templateBinding;
        if (
          label.properties.meta?.assetNameOwnerId === node.id &&
          (!labelBinding ||
            labelBinding.kind === "hidden" ||
            labelBinding.kind === "assetName")
        )
          label.properties.templateBinding = {
            kind: "assetName",
            ownerId: node.id,
          };
      }
    }
    if (nextBinding.kind === "fixed" && node.type === "assetSelector") {
      for (const label of draftGraph.value.nodes) {
        if (label.properties.meta?.assetNameOwnerId === node.id) {
          label.properties.templateBinding = { kind: "fixed" };
          delete label.properties.templateScope;
        }
      }
    }
    if (nextBinding.kind === "hidden" && node.type === "assetSelector") {
      for (const label of draftGraph.value.nodes) {
        if (
          label.properties.meta?.assetNameOwnerId === node.id &&
          label.properties.templateBinding?.kind === "assetName"
        )
          label.properties.templateBinding = { kind: "hidden" };
      }
    }
    if (nextBinding.kind === "assetName") {
      node.properties.meta = {
        ...node.properties.meta,
        assetNameOwnerId: nextBinding.ownerId,
      };
      const owner = draftGraph.value.nodes.find(
        (item) => item.id === nextBinding.ownerId,
      );
      if (owner)
        owner.properties.assetName = {
          ...owner.properties.assetName,
          visible: true,
          labelNodeId: nodeId,
        };
    }
    const previousRules = draftRules.value;
    draftRules.value = inferRepeatRules(draftGraph.value).map((rule) => {
      const previous = previousRules.find(
        (item) =>
          item.slot === rule.slot &&
          item.role === rule.role &&
          item.prototypeNodeId === rule.prototypeNodeId,
      );
      return previous || rule;
    });
  };
  const selectDraftNode = (nodeId: string) => {
    if (draftGraph.value.nodes.some((node) => node.id === nodeId))
      selectedDraftNodeId.value = nodeId;
  };
  const applySelectedBinding = (binding: TemplateBinding) => {
    if (!selectedDraftNodeId.value) return;
    updateBinding(selectedDraftNodeId.value, binding);
  };
  const bindingMatches = (
    left: TemplateBinding | undefined,
    right: TemplateBinding,
  ) => JSON.stringify(left) === JSON.stringify(right);
  const bindTemplateField = (binding: TemplateBinding, nodeId: string) => {
    const current = draftGraph.value.nodes.find((node) =>
      bindingMatches(node.properties.templateBinding, binding),
    );
    if (current && current.id !== nodeId) updateBinding(current.id, undefined);
    updateBinding(nodeId, binding);
    selectDraftNode(nodeId);
  };
  const unbindTemplateField = (binding: TemplateBinding) => {
    for (const node of draftGraph.value.nodes.filter((item) =>
      bindingMatches(item.properties.templateBinding, binding),
    ))
      updateBinding(node.id, undefined);
    selectedDraftNodeId.value = "";
  };
  const setMemberLayoutMode = (mode: TemplateMemberLayout["mode"]) => {
    if (mode === "expanded") {
      draftMemberLayout.value = { mode };
      return;
    }
    const group = draftGraph.value.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return (
        node.type === "dynamic-group" &&
        binding?.kind === "member" &&
        binding.slot > 0
      );
    });
    if (!group) return;
    draftMemberLayout.value = {
      mode,
      prototypeGroupId: group.id,
      direction: "horizontal",
      gap: 12,
    };
    selectDraftNode(group.id);
  };
  const updateMemberRepeatLayout = (
    patch: Partial<Extract<TemplateMemberLayout, { mode: "repeat" }>>,
  ) => {
    if (draftMemberLayout.value.mode !== "repeat") return;
    draftMemberLayout.value = { ...draftMemberLayout.value, ...patch };
    if (patch.prototypeGroupId) selectDraftNode(patch.prototypeGroupId);
  };
  const updateDraftNodeAppearance = (
    nodeId: string,
    patch: {
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
      stroke: string;
      strokeWidth: number;
      radius: number;
      opacity: number;
      textColor: string;
      fontSize: number;
      textContent?: string;
      imageUrl?: string;
    },
  ) => {
    const node = draftGraph.value.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    node.x = patch.x;
    node.y = patch.y;
    const style = normalizeNodeStyle({
      ...node.properties.style,
      width: patch.width,
      height: patch.height,
      fill: patch.fill,
      stroke: patch.stroke,
      strokeWidth: patch.strokeWidth,
      radius: patch.radius,
      opacity: patch.opacity,
      textStyle: {
        ...node.properties.style.textStyle,
        color: patch.textColor,
        fontSize: patch.fontSize,
      },
    });
    node.properties.style = style;
    node.width = style.width;
    node.height = style.height;
    if (patch.textContent != null && node.type === "textNode")
      node.properties.text = { content: patch.textContent, rich: false };
    if (patch.imageUrl != null && node.type === "imageNode")
      node.properties.image = { ...node.properties.image, url: patch.imageUrl };
  };
  const saveCapture = () =>
    attempt(() => {
      for (const node of draftGraph.value.nodes) {
        const ownerId = node.properties.meta?.assetNameOwnerId;
        if (!ownerId) continue;
        const owner = draftGraph.value.nodes.find(
          (item) => item.id === ownerId,
        );
        if (owner)
          owner.properties.assetName = {
            ...owner.properties.assetName,
            labelNodeId: node.id,
            offsetX: node.x! - owner.x!,
            offsetY: node.y! - owner.y! - owner.properties.style.height / 2,
          };
      }
      const template = captureTeamTemplate(
        draftName.value,
        draftGraph.value,
        draftRules.value,
        !saveAsCopy.value && overwriteId.value
          ? overwriteId.value
          : createTemplateId(),
        draftMemberLayout.value,
      );
      saveToLibrary(template);
      editSources.set(options.filesStore.activeFileId, template.id);
      captureVisible.value = false;
      managerId.value = template.id;
      managerVisible.value = true;
      options.showMessage("success", "阵容模板已保存");
    });
  const download = (all: boolean) =>
    attempt(() => {
      const payload = all
        ? createTeamTemplateBundle(templates.value)
        : managedTemplate.value;
      if (!payload) return;
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = all
        ? "onmyoji-flow-templates.json"
        : "onmyoji-flow-template.json";
      link.click();
      URL.revokeObjectURL(url);
    });
  const importFile = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    try {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024)
        throw new Error("模板文件超过 10 MB，请拆分导入");
      const next = mergeTeamTemplateImport(
        readTeamTemplateLibrary(),
        JSON.parse(await file.text()),
      );
      commit(next);
      managerId.value = next.templates[next.templates.length - 1].id;
      options.showMessage("success", "模板已导入");
    } catch (error) {
      report(error);
    } finally {
      input.value = "";
    }
  };
  const prepareTeamCodeImport = (
    source: Record<string, unknown>,
    code: string,
  ) => {
    const formationValidation = options.formationValidation();
    if (!selectedId.value) {
      return {
        rootDocument: projectTeamCodeImportSource(source, {
          formationValidation,
        }),
        warnings: [],
      };
    }
    const adapted = adaptTeamCodeDocument(source, code);
    const template = selectedTemplate.value;
    if (!template) throw new Error("所选模板不存在，请重新选择模板");
    const result = instantiateTeamTemplate(template, adapted.data);
    if (formationValidation) ensureTemplateValidationGroups(result.graph);
    for (const node of result.graph.nodes) {
      const b = node.properties.templateBinding;
      if (node.properties.groupMeta)
        node.properties.groupMeta.ruleEnabled =
          formationValidation && !(b?.kind === "member" && b.slot === 0);
    }
    validateTemplateGraph(result.graph);
    adapted.root.fileList[0].graphRawData = result.graph;
    return { rootDocument: adapted.root, warnings: result.warnings };
  };
  return {
    templates,
    selectedId,
    selectedTemplate,
    managerVisible,
    managerId,
    managedTemplate,
    captureVisible,
    draftName,
    draftGraph,
    selectedDraftNodeId,
    selectedDraftNode,
    draftMemberLayout,
    draftRules,
    overwriteId,
    saveAsCopy,
    openManager,
    openCapture,
    setDefault,
    chooseForImport,
    cloneManaged,
    renameManaged,
    deleteManaged,
    editManaged,
    updateBinding,
    selectDraftNode,
    applySelectedBinding,
    bindTemplateField,
    unbindTemplateField,
    setMemberLayoutMode,
    updateMemberRepeatLayout,
    updateDraftNodeAppearance,
    saveCapture,
    download,
    importFile,
    prepareTeamCodeImport,
  };
}
