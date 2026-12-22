<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GraphNode } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import type { TemplateBinding } from "@/types/teamTemplate";
import type { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { templateAuthoringEnabled as defaultAuthoring } from "@/utils/templateAuthoring";
import { isBuiltinTeamTemplate } from "@/configs/teamTemplates";
import { templateFields, type TemplateField } from "@/utils/templateFields";
import {
  canEditTeamField,
  isAssetNameLabel,
  matchesTeamField,
  supportsTeamField,
  teamFieldForBinding,
  teamFieldGroupLabel,
} from "@/utils/templateFieldAuthoring";
import TeamFieldBindingEditor from "./TeamFieldBindingEditor.vue";
import TeamPresentationOptions from "./TeamPresentationOptions.vue";
import TeamTemplatePreview from "./TeamTemplatePreview.vue";
import TemplateTrialStudio from "./TemplateTrialStudio.vue";

// The controller is reactive in the owning toolbar; it is never shared globally.
const props = withDefaults(
  defineProps<{
    controller: ReturnType<typeof useTeamTemplates>;
    authoring?: boolean;
    choosingTheme?: boolean;
    builtinsOnly?: boolean;
  }>(),
  { authoring: defaultAuthoring },
);
const templateAuthoringEnabled = computed(() => props.authoring);
const c = computed(() => props.controller);
const emit = defineEmits<{
  "use-template": [];
  "choose-theme": [id: string];
}>();
const unavailable = computed(
  () => props.builtinsOnly && !isBuiltinTeamTemplate(c.value.managerId.value),
);
const useTemplate = () => {
  if (props.choosingTheme) {
    emit("choose-theme", c.value.managerId.value);
    c.value.managerVisible.value = false;
    return;
  }
  c.value.useManaged();
  emit("use-template");
};
const inputRef = ref<HTMLInputElement | null>(null);
const rename = ref("");
const elementEditorVisible = ref(false);
const selectedFieldId = ref("onmyoji-main");
const trialVisible = ref(false);
const canRepeatSingle = computed(
  () =>
    c.value.draftMemberLayout.value.mode === "expanded" &&
    c.value.draftGraph.value.nodes.filter((n) => {
      const b = n.properties.templateBinding;
      return b?.kind === "asset" && b.role === "main" && b.slot > 0;
    }).length === 1,
);
const repeatSingle = (direction: "horizontal" | "vertical") => {
  c.value.setMemberLayoutMode("repeat");
  c.value.updateMemberRepeatLayout({ direction });
};
const trialQrInput = ref<HTMLInputElement | null>(null);
const trialResult = computed(() =>
  trialVisible.value ? c.value.previewCapture() : undefined,
);
const chooseTrialQr = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) c.value.setTrialQrFile(file);
  input.value = "";
};
type ElementEditorDraft = {
  nodeId: string;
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
  textContent: string;
  imageUrl: string;
};
const elementEditorDraft = ref<ElementEditorDraft | null>(null);
watch(
  () => c.value.managedTemplate.value?.name,
  (name) => {
    rename.value = name || "";
  },
  { immediate: true },
);
const labelForNode = (node?: Partial<GraphNode>) =>
  node?.properties?.selectedAsset?.name ||
  node?.properties?.text?.content
    ?.replace(/<[^>]*>|\u200b/g, "")
    .trim()
    .slice(0, 30) ||
  node?.properties?.groupMeta?.groupName ||
  (node?.type === "textNode" ? "空白文字" : node?.type || "");
const selectedNode = computed(() => c.value.selectedDraftNode.value);
type TemplateTreeField = {
  id: string;
  label: string;
  binding?: TemplateBinding;
  source?: TemplateField;
  kind: "single" | "collection" | "member-layout" | "unsupported" | "branch";
  slot?: number;
  role?: "skill" | "yuhun";
  children?: TemplateTreeField[];
};
const treeField = (
  source: TemplateField,
  id: string,
  label = source.label,
): TemplateTreeField => ({
  id,
  label,
  kind: "single",
  source,
  binding: source.binding,
});
const memberTextFields = (slot: number) =>
  templateFields(slot)
    .filter((field) => field.type === "textNode")
    .map((field) => treeField(field, `member-${slot}-${field.id}`));
const portraitField = (slot: number, id: string, label: string) =>
  treeField(
    templateFields(slot).find((field) => field.id === "main")!,
    id,
    label,
  );
const activeMember = ref(1);
const memberName = (slot: number) => {
  const main = c.value.draftGraph.value.nodes.find((node) => {
    const b = node.properties.templateBinding;
    return b?.kind === "asset" && b.role === "main" && b.slot === slot;
  });
  return main?.properties.selectedAsset?.name || "";
};
const memberField = (slot: number): TemplateTreeField => ({
  id: `shikigami-${slot}`,
  label: [`式神 ${slot}`, memberName(slot)].filter(Boolean).join(" · "),
  slot,
  kind: "branch",
  children: [
    portraitField(slot, `shikigami-${slot}-main`, "式神图标"),
    {
      id: `shikigami-${slot}-yuhun`,
      label: "御魂图标",
      kind: "collection",
      slot,
      role: "yuhun",
    },
    ...memberTextFields(slot),
  ],
});
const prototypeSlot = computed(() => {
  const layout = c.value.draftMemberLayout.value;
  if (layout.mode !== "repeat") return 1;
  const group = c.value.draftGraph.value.nodes.find(
    (node) => node.id === layout.prototypeGroupId,
  );
  const binding = group?.properties.templateBinding;
  return binding?.kind === "member" ? binding.slot : 1;
});
const teamField = (fieldId: string, id: string, label?: string) => {
  const source = templateFields(null).find((field) => field.id === fieldId)!;
  return treeField(source, id, label);
};
watch(
  () => c.value.captureVisible.value,
  (visible) => {
    if (visible) {
      selectedFieldId.value = "onmyoji-main";
      activeMember.value = 1;
      trialVisible.value = c.value.startInTrial.value;
    }
  },
  { immediate: true },
);
const templateTree = computed<TemplateTreeField[]>(() => [
  {
    id: "team",
    label: "阵容",
    kind: "branch",
    children: [
      teamField("teamName", "team-name", "阵容标题"),
      teamField("teamQr", "team-qr"),
      teamField("teamDescription", "team-description"),
      teamField("speedChain", "team-speed"),
      teamField("summary", "team-summary"),
    ],
  },
  {
    id: "onmyoji",
    label: "阴阳师",
    kind: "branch",
    children: [
      portraitField(0, "onmyoji-main", "阴阳师图标"),
      {
        id: "onmyoji-skill",
        label: "阴阳师技能",
        kind: "collection",
        slot: 0,
        role: "skill",
      },
      ...memberTextFields(0),
      { id: "onmyoji-familiar", label: "阴阳师契灵", kind: "unsupported" },
    ],
  },
  {
    id: "shikigami",
    label: "式神",
    kind: "branch",
    children: [
      { id: "shikigami-layout", label: "展开 / 重复", kind: "member-layout" },
      ...(c.value.draftMemberLayout.value.mode === "expanded"
        ? Array.from({ length: 6 }, (_, index) => memberField(index + 1))
        : [memberField(prototypeSlot.value)]),
    ],
  },
]);
const findTemplateField = (
  entries: TemplateTreeField[],
  id: string,
): TemplateTreeField | undefined => {
  for (const entry of entries) {
    if (entry.id === id) return entry;
    const child = entry.children && findTemplateField(entry.children, id);
    if (child) return child;
  }
};
const selectedField = computed(() =>
  findTemplateField(templateTree.value, selectedFieldId.value),
);
const mobileFieldGroups = computed(() =>
  templateTree.value.flatMap((branch) => {
    const fields = branch.children || [];
    return [
      {
        id: branch.id,
        label: branch.label,
        fields: fields.filter((field) => field.kind !== "branch"),
      },
      ...fields.flatMap((field) =>
        field.children
          ? [{ id: field.id, label: field.label, fields: field.children }]
          : [],
      ),
    ];
  }),
);

const boundNodes = (field?: TemplateTreeField) => {
  if (!field) return [];
  return c.value.draftGraph.value.nodes.filter((node) => {
    const binding = node.properties.templateBinding;
    if (field.source) return matchesTeamField(binding, field.source);
    return (
      field.kind === "collection" &&
      binding?.kind === "asset" &&
      binding.slot === field.slot &&
      binding.role === field.role
    );
  });
};
const selectedFieldNodes = computed(() => boundNodes(selectedField.value));
const selectedFieldNode = computed(
  () =>
    selectedFieldNodes.value.find(
      (node) => node.id === selectedNode.value?.id,
    ) ?? selectedFieldNodes.value[0],
);
const selectedCollectionPrototype = computed(() => {
  const nodes = [...selectedFieldNodes.value].sort(
    (left, right) =>
      ((left.properties.templateBinding as any)?.index || 0) -
      ((right.properties.templateBinding as any)?.index || 0),
  );
  return nodes[nodes.length - 1];
});
const fieldCandidates = computed(() => {
  const field = selectedField.value;
  if (!field) return [];
  const source = field.source;
  if (source)
    return c.value.draftGraph.value.nodes.filter(
      (node) =>
        supportsTeamField(node, source) ||
        matchesTeamField(node.properties.templateBinding, source),
    );
  if (field.kind === "collection") {
    const library = field.role === "skill" ? "onmyojiSkill" : "yuhun";
    return c.value.draftGraph.value.nodes.filter(
      (node) =>
        node.type === "assetSelector" &&
        node.properties.assetLibrary === library,
    );
  }
  return [];
});
const selectTemplateField = (field: TemplateTreeField) => {
  if (field.kind === "branch") {
    if (field.slot && field.children?.length) {
      if (
        activeMember.value === field.slot &&
        c.value.draftMemberLayout.value.mode === "expanded"
      ) {
        activeMember.value = 0;
        return;
      }
      activeMember.value = field.slot;
      selectTemplateField(field.children[0]);
    }
    return;
  }
  selectedFieldId.value = field.id;
  const nodes = boundNodes(field);
  const node = nodes[nodes.length - 1];
  if (node) c.value.selectDraftNode(node.id);
  else c.value.selectedDraftNodeId.value = "";
};
const selectMobileField = (event: Event) => {
  const id = (event.target as HTMLSelectElement).value;
  const field = findTemplateField(templateTree.value, id);
  if (!field) return;
  const slot =
    field.binding && "slot" in field.binding ? field.binding.slot : field.slot;
  if (slot) activeMember.value = slot;
  selectTemplateField(field);
};
const selectedMember = computed(() => {
  const field = selectedField.value;
  const binding = field?.binding;
  const slot = binding && "slot" in binding ? binding.slot : field?.slot;
  return slot ? memberField(slot).label : "";
});
const candidateLabel = (node: GraphNode) => {
  const match = teamFieldForBinding(node.properties.templateBinding);
  return match
    ? [
        teamFieldGroupLabel(match.slot),
        match.field.label,
        labelForNode(node),
      ].join(" · ")
    : labelForNode(node);
};
const setSelectedFieldBinding = (nodeId: string) => {
  const field = selectedField.value;
  if (!field || field.kind === "unsupported" || field.kind === "member-layout")
    return;
  if (nodeId === "__none__") {
    if (field.kind === "collection")
      boundNodes(field).forEach((node) =>
        c.value.unbindTemplateField(node.properties.templateBinding!),
      );
    else if (selectedFieldNode.value) {
      c.value.updateBinding(selectedFieldNode.value.id, undefined);
    }
    return;
  }
  const node = fieldCandidates.value.find(
    (candidate) => candidate.id === nodeId,
  );
  if (!node) return;
  if (boundNodes(field).includes(node)) {
    c.value.selectDraftNode(nodeId);
    return;
  }
  if (field.kind === "single" && field.binding) {
    if (field.source?.type === "textNode") {
      c.value.updateBinding(nodeId, field.binding);
      c.value.selectDraftNode(nodeId);
    } else {
      c.value.bindTemplateField(field.binding, nodeId);
    }
  }
  if (field.kind === "collection") {
    const source =
      selectedCollectionPrototype.value?.properties.templateBinding;
    c.value.bindTemplateField(
      source?.kind === "asset"
        ? source
        : { kind: "asset", slot: field.slot!, role: field.role!, index: 0 },
      nodeId,
    );
  }
};
const selectPreviewNode = (nodeId: string) => {
  c.value.selectDraftNode(nodeId);
  const node = selectedNode.value;
  const binding = node?.properties.templateBinding;
  if (!node || !binding || isAssetNameLabel(node)) return;
  const field = mobileFieldGroups.value
    .flatMap((group) => group.fields)
    .find((item) =>
      item.source
        ? matchesTeamField(binding, item.source)
        : item.kind === "collection" &&
          binding.kind === "asset" &&
          binding.slot === item.slot &&
          binding.role === item.role,
    );
  if (!field) return;
  selectedFieldId.value = field.id;
  if ("slot" in binding && binding.slot) activeMember.value = binding.slot;
};
function locateTrialField(slot: number | null, fieldId: string) {
  // A generated repeat only owns one real text box in the design.
  const ownerSlot =
    slot && c.value.draftMemberLayout.value.mode === "repeat"
      ? prototypeSlot.value
      : slot;
  if (ownerSlot) activeMember.value = ownerSlot;
  const target = mobileFieldGroups.value
    .flatMap((g) => g.fields)
    .find((f) => {
      const b = f.source?.binding;
      return (
        f.source?.id === fieldId &&
        b &&
        ("slot" in b ? (b.slot ?? null) : null) === ownerSlot
      );
    });
  if (target) {
    trialVisible.value = false;
    selectTemplateField(target);
  }
}
const occupiedResources = computed(() =>
  c.value.draftGraph.value.nodes.flatMap((node) => {
    const binding = node.properties.templateBinding;
    return node.id !== selectedNode.value?.id && binding?.kind === "asset"
      ? [binding]
      : [];
  }),
);
const updateNodeField = (binding: TemplateBinding) => {
  const node = selectedNode.value;
  if (!node) return;
  c.value.updateBinding(node.id, binding);
  selectPreviewNode(node.id);
};
const collectionRule = computed(() => {
  const field = selectedField.value;
  if (field?.kind !== "collection") return;
  return c.value.draftRules.value.find(
    (rule) => rule.slot === field.slot && rule.role === field.role,
  );
});
const collectionDirection = computed(() =>
  Math.abs(collectionRule.value?.stepY || 0) >
  Math.abs(collectionRule.value?.stepX || 0)
    ? "vertical"
    : "horizontal",
);
const collectionGap = computed(() => {
  const node = selectedCollectionPrototype.value;
  const rule = collectionRule.value;
  if (!node || !rule) return 12;
  const size =
    collectionDirection.value === "horizontal"
      ? node.properties.style.width
      : node.properties.style.height;
  return Math.max(
    0,
    Math.abs(
      collectionDirection.value === "horizontal" ? rule.stepX : rule.stepY,
    ) - size,
  );
});
const updateCollectionLayout = (
  direction: "horizontal" | "vertical",
  gap = collectionGap.value,
) => {
  const node = selectedCollectionPrototype.value;
  const rule = collectionRule.value;
  if (!node || !rule) return;
  const step =
    (direction === "horizontal"
      ? node.properties.style.width
      : node.properties.style.height) + Math.max(0, gap || 0);
  rule.stepX = direction === "horizontal" ? step : 0;
  rule.stepY = direction === "vertical" ? step : 0;
};
const openElementEditor = () => {
  const node = selectedNode.value;
  if (!node) return;
  const style = normalizeNodeStyle(node.properties.style, {
    width: node.width,
    height: node.height,
  });
  elementEditorDraft.value = {
    nodeId: node.id,
    x: node.x || 0,
    y: node.y || 0,
    width: style.width,
    height: style.height,
    fill: style.fill || "transparent",
    stroke: style.stroke || "transparent",
    strokeWidth: style.strokeWidth || 0,
    radius: Array.isArray(style.radius) ? style.radius[0] : style.radius || 0,
    opacity: style.opacity ?? 1,
    textColor: style.textStyle?.color || "#303133",
    fontSize: style.textStyle?.fontSize || 14,
    textContent: node.properties.text?.content || "",
    imageUrl: node.properties.image?.url || "",
  };
  elementEditorVisible.value = true;
};
const saveElementEditor = () => {
  const draft = elementEditorDraft.value;
  if (!draft) return;
  c.value.updateDraftNodeAppearance(draft.nodeId, draft);
  elementEditorVisible.value = false;
};
</script>

<template>
  <el-dialog
    class="onmyoji-flow-dialog"
    v-model="c.managerVisible.value"
    title="阵容模板"
    width="min(960px, 94vw)"
    destroy-on-close
  >
    <div class="template-actions">
      <el-button v-if="templateAuthoringEnabled" @click="c.openCapture"
        >保存当前画布为模板</el-button
      >
      <el-button class="flow-action" @click="inputRef?.click()"
        >导入模板</el-button
      >
      <el-button type="primary" plain @click="c.download('originals')"
        >导出原创六款</el-button
      >
      <el-button @click="c.download(true)">导出模板库</el-button>
      <input
        ref="inputRef"
        type="file"
        accept=".json,application/json"
        hidden
        @change="c.importFile"
      />
    </div>
    <div class="template-manager">
      <div class="template-list">
        <button
          v-for="item in c.templates.value"
          :key="item.id"
          type="button"
          :class="[
            'template-choice',
            { active: c.managerId.value === item.id },
          ]"
          @click="c.managerId.value = item.id"
        >
          <strong>{{ item.name }}</strong>
          <span
            >{{ isBuiltinTeamTemplate(item.id) ? "原创模板" : "我的模板"
            }}{{ c.defaultId.value === item.id ? " · 默认" : "" }}</span
          >
        </button>
      </div>
      <div v-if="c.managedTemplate.value" class="template-detail">
        <TeamTemplatePreview
          :graph="c.managedPreview.value ?? c.managedTemplate.value.graph"
        />
        <div class="template-actions">
          <el-button
            type="primary"
            @click="useTemplate"
            :disabled="unavailable"
            >{{
              choosingTheme
                ? unavailable
                  ? "仅限常规竖版"
                  : "选择此主题"
                : "用此模板出图"
            }}</el-button
          >
          <el-button v-if="templateAuthoringEnabled" @click="c.openManagedTrial"
            >试套与调整</el-button
          >
          <el-button @click="c.setDefault(c.managerId.value)"
            >设为默认</el-button
          >
          <el-button v-if="templateAuthoringEnabled" @click="c.editManaged"
            >编辑副本</el-button
          >
          <el-button @click="c.cloneManaged">复制模板</el-button>
          <el-button @click="c.download(false)">导出</el-button>
          <el-popconfirm
            v-if="!isBuiltinTeamTemplate(c.managerId.value)"
            title="删除此模板？已生成的阵容不受影响。"
            @confirm="c.deleteManaged"
          >
            <template #reference
              ><el-button type="danger" plain>删除</el-button></template
            >
          </el-popconfirm>
        </div>
        <div
          v-if="!isBuiltinTeamTemplate(c.managerId.value)"
          class="template-actions"
        >
          <el-input v-model="rename" aria-label="模板名称" maxlength="80" />
          <el-button @click="c.renameManaged(rename)">重命名</el-button>
        </div>
        <p v-if="templateAuthoringEnabled" class="template-hint">
          「试套与调整」会另存为新模板。需要移动元素时，选「编辑副本」。
        </p>
      </div>
    </div>
  </el-dialog>

  <el-dialog
    v-if="templateAuthoringEnabled"
    class="onmyoji-flow-dialog template-capture-dialog"
    :class="{ 'live-template-trial': trialVisible }"
    v-model="c.captureVisible.value"
    title="保存为阵容模板"
    top="4vh"
    width="min(1440px, 98vw)"
    destroy-on-close
    append-to-body
  >
    <el-input
      v-model="c.draftName.value"
      class="template-draft-name"
      aria-label="模板名称"
      placeholder="模板名称"
      maxlength="80"
    />
    <p v-if="!trialVisible" class="template-hint">
      选择模板字段，再从预览或列表绑定画布元素。点「试套阵容」检查换队后的显示效果。
    </p>
    <div
      class="template-authoring"
      :class="{ 'template-authoring-trial': trialVisible }"
    >
      <section v-if="!trialVisible" class="template-model-panel">
        <h4>模板结构</h4>

        <div class="template-tree" role="tree" aria-label="阵容模板结构">
          <div
            v-for="branch in templateTree"
            :key="branch.id"
            class="template-tree-branch"
          >
            <strong>{{ branch.label }}</strong>
            <div
              v-for="field in branch.children"
              :key="field.id"
              class="template-tree-field"
            >
              <button
                type="button"
                :class="{ active: selectedFieldId === field.id }"
                @click="selectTemplateField(field)"
              >
                {{ field.label }}
                <span v-if="field.kind === 'branch'" class="member-toggle">{{
                  activeMember === field.slot ||
                  c.draftMemberLayout.value.mode === "repeat"
                    ? "−"
                    : "+"
                }}</span>
                <span
                  v-else-if="boundNodes(field).length"
                  class="bound-status-dot"
                  title="已绑定"
                  aria-label="已绑定"
                ></span>
              </button>
              <div
                v-if="
                  field.children &&
                  (activeMember === field.slot ||
                    c.draftMemberLayout.value.mode === 'repeat')
                "
                class="template-tree-children"
              >
                <template v-for="child in field.children" :key="child.id">
                  <button
                    type="button"
                    :class="{ active: selectedFieldId === child.id }"
                    @click="selectTemplateField(child)"
                  >
                    {{ child.label }}
                    <span v-if="boundNodes(child).length" class="bound-status"
                      >已绑定</span
                    >
                  </button>
                  <div v-if="child.children" class="template-tree-children">
                    <button
                      v-for="leaf in child.children"
                      :key="leaf.id"
                      type="button"
                      :class="{ active: selectedFieldId === leaf.id }"
                      @click="selectTemplateField(leaf)"
                    >
                      {{ leaf.label }}
                    </button>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </section>
      <label v-if="!trialVisible" class="template-mobile-field">
        <span>模板字段</span>
        <select :value="selectedFieldId" @change="selectMobileField">
          <optgroup
            v-for="group in mobileFieldGroups"
            :key="group.id"
            :label="group.label"
          >
            <option
              v-for="field in group.fields"
              :key="field.id"
              :value="field.id"
            >
              {{ field.label }}
            </option>
          </optgroup>
        </select>
      </label>
      <section class="template-right-panel">
        <div class="template-panel-heading">
          <div>
            <h4>
              {{
                trialVisible
                  ? c.trialSource.value === "code"
                    ? "试套阵容"
                    : "试套阵容 · 本地样例"
                  : "模板预览"
              }}
            </h4>
          </div>
          <div class="template-trial-actions">
            <template v-if="trialVisible">
              <el-radio-group
                v-model="c.trialSource.value"
                size="small"
                aria-label="试套样本"
              >
                <el-radio-button :value="6">六槽</el-radio-button>
                <el-radio-button :value="7">七槽</el-radio-button>
                <el-radio-button value="code">真实阵容码</el-radio-button>
              </el-radio-group>
              <el-button
                v-if="
                  c.canTrialCard.value &&
                  (c.trialSource.value !== 'code' || !c.trialSample.value)
                "
                size="small"
                :disabled="c.trialPending.value"
                @click="c.trialFromCard"
                >使用本卡</el-button
              >
              <el-button size="small" @click="trialVisible = false"
                >返回编辑</el-button
              >
            </template>
            <el-button v-else size="small" @click="trialVisible = true"
              >试套阵容</el-button
            >
          </div>
        </div>
        <div
          v-if="trialVisible && c.trialSource.value === 'code'"
          class="template-trial-code"
        >
          <div v-show="!c.trialSample.value" class="template-trial-actions">
            <el-input
              class="template-trial-input"
              aria-label="试套阵容码"
              placeholder="粘贴 #TA# 阵容码"
              :model-value="c.trialCode.value"
              @update:model-value="c.setTrialCode"
              @keyup.enter="c.submitTrial"
            />
            <input
              ref="trialQrInput"
              type="file"
              accept="image/*"
              hidden
              @change="chooseTrialQr"
            />
            <el-button
              class="flow-action"
              size="small"
              @click="trialQrInput?.click()"
              >选择二维码图片</el-button
            >
            <el-button
              type="primary"
              size="small"
              :loading="c.trialPending.value"
              :disabled="
                !!c.trialSample.value ||
                (!c.trialCode.value.trim() && !c.trialQrFile.value)
              "
              @click="c.submitTrial"
              >解析并试套</el-button
            >
          </div>
          <div class="template-trial-status" role="status">
            <p v-if="c.trialSample.value" class="template-trial-team">
              <strong>{{ c.trialSample.value.teamName }}</strong>
              <span> · {{ c.trialSample.value.members.length }} 槽</span>
              <button
                class="trial-link"
                type="button"
                @click="c.setTrialCode('')"
              >
                换码
              </button>
            </p>
            <p v-else-if="c.trialPending.value">正在解析阵容码…</p>
            <p v-else-if="c.trialQrFile.value">
              {{ c.trialQrFile.value.name }}
            </p>
          </div>
          <el-alert
            v-if="c.trialError.value"
            :title="c.trialError.value"
            type="error"
            :closable="false"
          />
        </div>
        <div
          v-if="trialVisible && canRepeatSingle"
          class="template-trial-actions single-trial"
        >
          <span>只绑定了一位式神</span>
          <el-button size="small" @click="repeatSingle('horizontal')"
            >横向重复</el-button
          >
          <el-button size="small" @click="repeatSingle('vertical')"
            >纵向重复</el-button
          >
        </div>
        <div
          v-if="
            !trialVisible &&
            c.draftMemberLayout.value.mode === 'repeat' &&
            c.draftGraph.value.nodes.some(
              (n) => n.properties.meta?.templateRepeat,
            )
          "
          class="template-trial-actions single-trial"
        >
          <span
            >已沿用原模板的重复排列。要分别保留每位式神的改动，可切换为展开。</span
          >
          <el-button size="small" @click="c.setMemberLayoutMode('expanded')"
            >切换为展开</el-button
          >
        </div>
        <TemplateTrialStudio
          v-if="trialVisible && trialResult"
          v-model:draft="c.draftGraph.value"
          v-model:preferences="c.draftPresentation.value"
          :data="trialResult.trialDataInOrder ?? c.trialSample.value"
          :graph="trialResult.graph"
          :origins="trialResult.origins"
          :initial-node-id="c.trialInitialNodeId.value"
          @inspect="selectPreviewNode"
          @locate="locateTrialField"
        >
          <template #settings>
            <TeamPresentationOptions
              v-model="c.draftPresentation.value"
              :graph="c.draftGraph.value"
              :data="c.trialSample.value"
            />
          </template>
          <template #preview="{ selectedNodeId, select }">
            <TeamTemplatePreview
              v-if="trialResult.graph"
              class="template-trial-preview"
              :graph="trialResult.graph"
              :selected-node-id="selectedNodeId"
              @select="select"
            />
          </template>
        </TemplateTrialStudio>
        <template v-else>
          <TeamPresentationOptions
            v-model="c.draftPresentation.value"
            :graph="c.draftGraph.value"
            :data="c.trialSample.value"
          >
            <template #legend>模板默认显示</template>
          </TeamPresentationOptions>
          <TeamTemplatePreview
            :graph="c.draftGraph.value"
            :selected-node-id="c.selectedDraftNodeId.value"
            @select="selectPreviewNode"
          />
        </template>
        <el-alert
          v-if="trialResult?.error"
          :title="trialResult.error"
          type="error"
          :closable="false"
        />
        <el-alert
          v-for="warning in trialResult?.warnings ?? []"
          :key="warning"
          :title="warning"
          type="warning"
          :closable="false"
        />
        <section v-if="!trialVisible" class="template-inspector-panel">
          <template v-if="selectedField">
            <div class="template-panel-heading">
              <div>
                <h4>
                  {{ selectedMember ? selectedMember + " / " : ""
                  }}{{ selectedField.label }}
                </h4>
                <p v-if="selectedField.kind === 'collection'">
                  已绑定 {{ selectedFieldNodes.length }} 个画布节点
                </p>
              </div>
            </div>
            <template v-if="selectedField.kind === 'member-layout'">
              <label class="template-field-label">式神布局</label>
              <el-radio-group
                :model-value="c.draftMemberLayout.value.mode"
                @change="
                  (value: 'expanded' | 'repeat') => c.setMemberLayoutMode(value)
                "
              >
                <el-radio-button label="expanded">展开</el-radio-button>
                <el-radio-button label="repeat">重复</el-radio-button>
              </el-radio-group>
              <template v-if="c.draftMemberLayout.value.mode === 'repeat'">
                <label class="template-field-label">式神原型分组</label>
                <el-select
                  popper-class="onmyoji-flow-popper"
                  :model-value="c.draftMemberLayout.value.prototypeGroupId"
                  @change="
                    (value: string) =>
                      c.updateMemberRepeatLayout({ prototypeGroupId: value })
                  "
                >
                  <el-option
                    v-for="node in c.draftGraph.value.nodes.filter(
                      (item) =>
                        item.type === 'dynamic-group' &&
                        item.properties.templateBinding?.kind === 'member' &&
                        item.properties.templateBinding.slot > 0,
                    )"
                    :key="node.id"
                    :label="labelForNode(node) || '式神成员分组'"
                    :value="node.id"
                  />
                </el-select>
                <label class="template-field-label">重复方向</label>
                <el-radio-group
                  :model-value="c.draftMemberLayout.value.direction"
                  @change="
                    (value: 'horizontal' | 'vertical') =>
                      c.updateMemberRepeatLayout({ direction: value })
                  "
                >
                  <el-radio-button label="horizontal">水平</el-radio-button>
                  <el-radio-button label="vertical">竖直</el-radio-button>
                </el-radio-group>
                <label class="template-field-label">成员间距</label>
                <el-input-number
                  :model-value="c.draftMemberLayout.value.gap"
                  :min="0"
                  @change="
                    (value: number) =>
                      c.updateMemberRepeatLayout({ gap: value || 0 })
                  "
                />
                <p class="template-field-help">
                  保存后，原型组会按此方向复制为式神 1–5 或
                  1–6，并保留组内的御魂、名称和装饰。
                </p>
              </template>
              <p v-else class="template-field-help">
                展开模式分别绑定式神
                1–6。只画一个并绑定式神头像，也可切换“重复”自动生成其余槽位。
              </p>
            </template>
            <template v-else-if="selectedField.kind === 'unsupported'">
              <el-alert
                type="info"
                :closable="false"
                title="当前 decode 数据未提供独立的阴阳师契灵字段"
              >
                可以在预览中添加图片或边框作为固定内容；它不会随阵容码替换。
              </el-alert>
            </template>
            <template v-else-if="selectedField.kind !== 'branch'">
              <label class="template-field-label">当前绑定节点</label>
              <el-select
                popper-class="onmyoji-flow-popper"
                :model-value="
                  selectedField.kind === 'collection'
                    ? selectedCollectionPrototype?.id || '__none__'
                    : selectedFieldNode?.id || '__none__'
                "
                placeholder="选择画布节点"
                filterable
                @change="setSelectedFieldBinding"
              >
                <el-option label="不绑定" value="__none__" />
                <el-option
                  v-for="node in fieldCandidates"
                  :key="node.id"
                  :label="candidateLabel(node)"
                  :value="node.id"
                />
              </el-select>
              <p class="template-field-help">
                {{
                  selectedField.kind === "collection"
                    ? "选择“不绑定”会隐藏这组资源。"
                    : "选择“不绑定”会隐藏当前绑定的元素。"
                }}
              </p>
              <div
                v-if="selectedFieldNodes.length > 1"
                class="template-bound-nodes"
              >
                <button
                  v-for="node in selectedFieldNodes"
                  :key="node.id"
                  type="button"
                  :class="{ active: c.selectedDraftNodeId.value === node.id }"
                  @click="c.selectDraftNode(node.id)"
                >
                  {{ labelForNode(node) || node.type }}
                </button>
              </div>
              <template
                v-if="selectedField.kind === 'collection' && collectionRule"
              >
                <label class="template-field-label">重复方向</label>
                <el-radio-group
                  :model-value="collectionDirection"
                  @change="
                    (value: 'horizontal' | 'vertical') =>
                      updateCollectionLayout(value)
                  "
                >
                  <el-radio-button label="horizontal">水平</el-radio-button>
                  <el-radio-button label="vertical">竖直</el-radio-button>
                </el-radio-group>
                <label class="template-field-label">间距</label>
                <el-input-number
                  :model-value="collectionGap"
                  :min="0"
                  @change="
                    (value: number) =>
                      updateCollectionLayout(collectionDirection, value || 0)
                  "
                />
              </template>
            </template>
          </template>
          <template v-if="selectedNode">
            <div class="template-node-editor">
              <div class="template-panel-heading">
                <div>
                  <h4>当前画布元素</h4>
                  <p>{{ labelForNode(selectedNode) }}</p>
                </div>
                <div class="template-node-actions">
                  <el-button
                    v-if="
                      fieldCandidates.includes(selectedNode) &&
                      !selectedFieldNodes.includes(selectedNode)
                    "
                    size="small"
                    type="primary"
                    @click="setSelectedFieldBinding(selectedNode.id)"
                    >绑定到当前字段</el-button
                  >
                  <el-button
                    v-if="
                      !canEditTeamField(selectedNode) &&
                      selectedNode.properties.templateBinding?.kind !==
                        'fixed' &&
                      selectedNode.properties.templateBinding?.kind !==
                        'assetName' &&
                      selectedNode.properties.templateBinding?.kind !== 'teamQr'
                    "
                    size="small"
                    @click="c.updateBinding(selectedNode.id, { kind: 'fixed' })"
                    >保留为固定内容</el-button
                  >
                  <el-button size="small" @click="openElementEditor"
                    >编辑样式</el-button
                  >
                </div>
              </div>
              <TeamFieldBindingEditor
                v-if="canEditTeamField(selectedNode)"
                :key="selectedNode.id"
                class="template-node-fields"
                :node="selectedNode"
                :occupied-resources="occupiedResources"
                expanded
                @change="updateNodeField"
              />
            </div>
          </template>
          <div
            v-if="!selectedField && !selectedNode"
            class="template-inspector-empty"
          >
            选择一个模板字段，或在预览中选择固定元素。
          </div>
        </section>
      </section>
    </div>
    <el-checkbox v-if="c.overwriteId.value" v-model="c.saveAsCopy.value"
      >另存为新模板</el-checkbox
    >
    <template #footer>
      <div class="trial-save-footer">
        <span v-if="trialVisible" class="trial-save-scope"
          >{{
            c.overwriteId.value && !c.saveAsCopy.value
              ? "更新已有模板"
              : "另存新模板"
          }}
          · 原画布不变</span
        >
        <el-button @click="c.captureVisible.value = false">取消</el-button>
        <el-button type="primary" @click="c.saveCapture">保存模板</el-button>
      </div>
    </template>
  </el-dialog>

  <el-dialog
    class="onmyoji-flow-dialog"
    v-if="templateAuthoringEnabled"
    v-model="elementEditorVisible"
    title="编辑模板元素"
    width="min(540px, 94vw)"
    append-to-body
  >
    <el-form v-if="elementEditorDraft" label-position="top">
      <div class="element-editor-grid">
        <el-form-item label="X 坐标">
          <el-input-number v-model="elementEditorDraft.x" />
        </el-form-item>
        <el-form-item label="Y 坐标">
          <el-input-number v-model="elementEditorDraft.y" />
        </el-form-item>
        <el-form-item label="宽度">
          <el-input-number v-model="elementEditorDraft.width" :min="1" />
        </el-form-item>
        <el-form-item label="高度">
          <el-input-number v-model="elementEditorDraft.height" :min="1" />
        </el-form-item>
        <el-form-item label="填充色">
          <el-input v-model="elementEditorDraft.fill" />
        </el-form-item>
        <el-form-item label="描边色">
          <el-input v-model="elementEditorDraft.stroke" />
        </el-form-item>
        <el-form-item label="描边宽度">
          <el-input-number v-model="elementEditorDraft.strokeWidth" :min="0" />
        </el-form-item>
        <el-form-item label="圆角">
          <el-input-number v-model="elementEditorDraft.radius" :min="0" />
        </el-form-item>
        <el-form-item label="不透明度">
          <el-input-number
            v-model="elementEditorDraft.opacity"
            :min="0"
            :max="1"
            :step="0.1"
          />
        </el-form-item>
        <el-form-item label="文字颜色">
          <el-input v-model="elementEditorDraft.textColor" />
        </el-form-item>
        <el-form-item label="文字大小">
          <el-input-number v-model="elementEditorDraft.fontSize" :min="1" />
        </el-form-item>
      </div>
      <el-form-item
        v-if="
          selectedNode?.type === 'textNode' &&
          selectedNode.properties.templateBinding?.kind === 'fixed'
        "
        label="固定文字"
      >
        <el-input
          v-model="elementEditorDraft.textContent"
          type="textarea"
          :rows="3"
        />
      </el-form-item>
      <el-form-item
        v-if="
          selectedNode?.type === 'imageNode' &&
          selectedNode.properties.templateBinding?.kind !== 'teamQr'
        "
        label="图片地址"
      >
        <el-input v-model="elementEditorDraft.imageUrl" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="elementEditorVisible = false">取消</el-button>
      <el-button type="primary" @click="saveElementEditor">应用</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.trial-save-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  row-gap: 5px;
}
.trial-save-scope {
  margin-right: auto;
  color: var(--el-text-color-regular, #606266);
  font-size: 12px;
  line-height: 1.35;
  text-align: left;
}
@media (max-width: 460px) {
  .trial-save-scope {
    max-width: calc(100% - 173px);
    font-size: 11px;
  }
}

:global(.template-capture-dialog.live-template-trial.el-dialog) {
  display: flex;
  flex-direction: column;
  max-height: 94dvh;
  margin-top: 3dvh !important;
  margin-bottom: 3dvh !important;
}
:global(.template-capture-dialog.live-template-trial .el-dialog__body) {
  overflow: auto;
  min-height: 0;
  flex: 1 1 auto;
}
:global(.template-capture-dialog.live-template-trial .el-dialog__header),
:global(.template-capture-dialog.live-template-trial .el-dialog__footer) {
  flex: none;
}
:global(.template-capture-dialog.live-template-trial .el-dialog__footer) {
  padding-top: 10px;
}
.live-template-trial .template-authoring {
  margin-top: 10px;
}
.live-template-trial .template-right-panel {
  gap: 8px;
}
.live-template-trial .template-trial-code:has(.template-trial-team) {
  padding: 3px 0;
}
.live-template-trial .template-trial-team {
  display: flex;
  gap: 5px;
  align-items: center;
}
.live-template-trial .template-trial-team strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.live-template-trial .template-trial-team span {
  flex: none;
}
.trial-link {
  border: none;
  padding: 3px 8px;
  flex: none;
  color: var(--el-color-primary, #406dda);
  background: transparent;
  cursor: pointer;
}
@media (max-width: 720px) {
  :global(.template-capture-dialog.live-template-trial.el-dialog) {
    padding: 12px;
    max-height: 97dvh;
    margin-top: 1.5dvh !important;
    margin-bottom: 1.5dvh !important;
  }
  .live-template-trial .template-right-panel {
    border: 0;
    padding: 0;
  }
  .live-template-trial .template-panel-heading > div:has(> h4) {
    display: none;
  }
  .live-template-trial .template-panel-heading .template-trial-actions {
    row-gap: 4px;
  }
  .live-template-trial .template-trial-actions {
    gap: 5px;
    width: 100%;
    align-items: center;
  }
  .live-template-trial .template-trial-actions :deep(.el-radio-button__inner),
  .live-template-trial .template-trial-actions :deep(.el-button) {
    padding: 7px 8px;
    min-height: 38px;
  }
  .live-template-trial .template-trial-actions :deep(.el-button:last-child) {
    margin-left: auto;
  }
  :global(.template-capture-dialog.live-template-trial .el-dialog__header) {
    padding-bottom: 8px;
  }
  :global(
    .template-capture-dialog.live-template-trial .el-dialog__footer .el-button
  ) {
    min-height: 40px;
  }
}

.template-manager {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 20px;
  margin-top: 16px;
}
.template-list {
  max-height: 450px;
  overflow: auto;
}
.template-choice {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  text-align: left;
  padding: 14px;
  margin-bottom: 8px;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
.template-choice.active {
  border-color: #409eff;
  background: #ecf5ff;
}
.template-choice span,
.template-hint {
  font-size: 12px;
  color: #737b88;
}
.template-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.template-actions .el-input {
  max-width: 260px;
}
.template-authoring {
  display: grid;
  grid-template-columns: minmax(180px, 0.65fr) minmax(0, 1.75fr);
  gap: 16px;
  margin-top: 16px;
}
.template-authoring-trial {
  grid-template-columns: minmax(0, 1fr);
}
.template-mobile-field {
  display: none;
}
.template-model-panel,
.template-right-panel,
.template-inspector-panel {
  min-width: 0;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  padding: 14px;
  background: #fff;
}
.template-model-panel h4,
.template-right-panel h4,
.template-inspector-panel h4 {
  margin: 0;
  font-size: 14px;
  color: #303133;
}
.template-model-panel > p,
.template-panel-heading p {
  margin: 5px 0 12px;
  color: #909399;
  font-size: 12px;
  line-height: 1.45;
}
.template-tree {
  max-height: min(60vh, 600px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 14px;
}
.member-toggle,
.bound-status {
  float: right;
  color: #64748b;
}
.bound-status {
  font-size: 11px;
}
.bound-status-dot {
  float: right;
  width: 5px;
  height: 5px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--el-color-primary, #409eff);
}
.template-tree-branch > strong {
  display: block;
  margin-bottom: 4px;
  color: #303133;
  font-size: 13px;
}
.template-tree-field > button,
.template-tree-children > button {
  display: block;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #606266;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  text-align: left;
}
.template-tree-field > button:hover,
.template-tree-children > button:hover {
  background: #f5f7fa;
}
.template-tree-field > button.active,
.template-tree-children > button.active {
  background: #ecf5ff;
  color: #409eff;
  font-weight: 600;
}
.template-tree-field > button::before,
.template-tree-children > button::before {
  display: inline-block;
  width: 12px;
  color: #a8abb2;
  content: "└";
}
.template-tree-children {
  margin-left: 13px;
  border-left: 1px solid #ebeef5;
}
.template-right-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.template-panel-heading {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  align-items: flex-start;
}
.single-trial {
  font-size: 13px;
  color: var(--el-text-color-regular, #606266);
}
.template-trial-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.template-trial-actions :deep(.el-button + .el-button),
.template-node-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
.template-trial-code {
  display: grid;
  gap: 8px;
}
.template-trial-code .template-trial-input {
  flex: 1 1 220px;
  min-width: 0;
}
.template-trial-status p {
  margin: 0;
  color: var(--el-text-color-regular, #606266);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.template-trial-status .template-trial-team strong {
  color: var(--el-text-color-primary, #303133);
  font-size: 13px;
}
.template-right-panel :deep(.template-preview) {
  margin: 0;
  min-height: 290px;
}
.template-right-panel :deep(.template-trial-preview .template-preview-canvas) {
  height: min(60vh, 470px);
}
.template-inspector-panel :deep(.el-select) {
  width: 100%;
}
.template-inspector-panel :deep(.el-input-number) {
  width: 160px;
}
.template-node-editor {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #ebeef5;
}
.template-node-fields {
  margin-top: 8px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
}
.template-node-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
.template-field-label {
  display: block;
  margin: 14px 0 6px;
  color: #606266;
  font-size: 12px;
}
.template-field-help {
  margin: 7px 0;
  color: #909399;
  font-size: 12px;
  line-height: 1.5;
}
.template-bound-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0;
}
.template-bound-nodes button {
  border: 1px solid #dcdfe6;
  border-radius: 999px;
  padding: 3px 8px;
  background: #fff;
  color: #606266;
  cursor: pointer;
  font-size: 12px;
}
.template-bound-nodes button.active {
  border-color: #409eff;
  background: #ecf5ff;
  color: #409eff;
}
.template-inspector-empty {
  display: grid;
  min-height: 180px;
  align-items: center;
  color: #909399;
  font-size: 13px;
  line-height: 1.6;
}
.element-editor-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
}
.element-editor-grid :deep(.el-input-number) {
  width: 100%;
}
@media (max-width: 720px) {
  :global(.template-capture-dialog.el-dialog) {
    --el-dialog-padding-primary: 12px;
  }
  .template-manager {
    grid-template-columns: minmax(0, 1fr);
  }
  .template-list {
    max-height: 160px;
  }
  .template-authoring {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .template-model-panel {
    display: none;
  }
  .template-mobile-field {
    display: grid;
    gap: 4px;
    color: var(--el-text-color-regular, #606266);
    font-size: 12px;
  }
  .template-mobile-field select {
    width: 100%;
    min-height: 44px;
    padding-inline: 8px;
    border: 1px solid var(--el-border-color, #dcdfe6);
    border-radius: 6px;
    background: var(--el-fill-color-blank, #fff);
    color: var(--el-text-color-primary, #303133);
    font: inherit;
    font-size: 16px;
  }
  .template-right-panel,
  .template-inspector-panel {
    padding: 10px;
  }
  .template-draft-name :deep(input),
  .template-trial-input :deep(input),
  .template-inspector-panel :deep(input) {
    font-size: 16px;
  }
  .template-trial-code .template-trial-input {
    flex-basis: 100%;
  }
  .template-trial-input :deep(.el-input__inner),
  .template-trial-actions :deep(.el-radio-button__inner),
  .template-trial-actions :deep(.el-button),
  .template-node-actions :deep(.el-button),
  .template-inspector-panel :deep(.el-select__wrapper) {
    min-height: 44px;
  }
  .template-trial-actions :deep(.el-radio-button__inner) {
    display: flex;
    align-items: center;
  }
  .template-right-panel :deep(.template-preview) {
    min-height: 0;
  }
  .template-right-panel :deep(.template-preview-canvas) {
    height: clamp(315px, 50dvh, 460px);
  }
  .template-right-panel
    :deep(.template-trial-preview .template-preview-canvas) {
    height: clamp(355px, 58dvh, 530px);
  }
  .element-editor-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
