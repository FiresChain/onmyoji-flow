<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GraphNode } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import type { TemplateBinding } from "@/types/teamTemplate";
import type { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { isBuiltinTeamTemplate } from "@/configs/teamTemplates";
import TeamTemplatePreview from "./TeamTemplatePreview.vue";

// The controller is reactive in the owning toolbar; it is never shared globally.
const props = defineProps<{
  controller: ReturnType<typeof useTeamTemplates>;
}>();
const c = computed(() => props.controller);
const inputRef = ref<HTMLInputElement | null>(null);
const rename = ref("");
const elementEditorVisible = ref(false);
const selectedFieldId = ref("onmyoji-main");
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
  node?.properties?.text?.content?.replace(/<[^>]*>/g, "").slice(0, 30) ||
  node?.properties?.groupMeta?.groupName ||
  node?.type ||
  "";
const selectedNode = computed(() => c.value.selectedDraftNode.value);
type TemplateTreeField = {
  id: string;
  label: string;
  binding?: TemplateBinding;
  kind: "single" | "collection" | "member-layout" | "unsupported" | "branch";
  slot?: number;
  role?: "skill" | "yuhun";
  children?: TemplateTreeField[];
};
const memberField = (slot: number): TemplateTreeField => ({
  id: `shikigami-${slot}`,
  label: `式神 ${slot}`,
  kind: "branch",
  children: [
    {
      id: `shikigami-${slot}-main`,
      label: "式神图标",
      kind: "single",
      binding: { kind: "asset", slot, role: "main", index: 0 },
    },
    {
      id: `shikigami-${slot}-yuhun`,
      label: "式神御魂",
      kind: "collection",
      slot,
      role: "yuhun",
    },
  ],
});
const templateTree = computed<TemplateTreeField[]>(() => [
  {
    id: "team",
    label: "阵容",
    kind: "branch",
    children: [
      {
        id: "team-name",
        label: "阵容标题",
        kind: "single",
        binding: { kind: "text", field: "teamName" },
      },
      {
        id: "team-description",
        label: "阵容说明",
        kind: "single",
        binding: { kind: "text", field: "teamDescription" },
      },
    ],
  },
  {
    id: "onmyoji",
    label: "阴阳师",
    kind: "branch",
    children: [
      {
        id: "onmyoji-main",
        label: "阴阳师图标",
        kind: "single",
        binding: { kind: "asset", slot: 0, role: "main", index: 0 },
      },
      {
        id: "onmyoji-skill",
        label: "阴阳师技能",
        kind: "collection",
        slot: 0,
        role: "skill",
      },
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
        ? Array.from({ length: 5 }, (_, index) => memberField(index + 1))
        : []),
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
const sameBinding = (left?: TemplateBinding, right?: TemplateBinding) =>
  JSON.stringify(left) === JSON.stringify(right);
const boundNodes = (field?: TemplateTreeField) => {
  if (!field) return [];
  return c.value.draftGraph.value.nodes.filter((node) => {
    const binding = node.properties.templateBinding;
    if (field.kind === "single") return sameBinding(binding, field.binding);
    return (
      field.kind === "collection" &&
      binding?.kind === "asset" &&
      binding.slot === field.slot &&
      binding.role === field.role
    );
  });
};
const selectedFieldNodes = computed(() => boundNodes(selectedField.value));
const selectedCollectionPrototype = computed(() => {
  const nodes = [...selectedFieldNodes.value].sort(
    (left, right) =>
      ((left.properties.templateBinding as any)?.index || 0) -
      ((right.properties.templateBinding as any)?.index || 0),
  );
  return nodes[nodes.length - 1];
});
const expectedLibrary = (binding?: TemplateBinding) => {
  if (binding?.kind !== "asset") return undefined;
  if (binding.role === "main") return binding.slot ? "shikigami" : "onmyoji";
  return binding.role === "skill" ? "onmyojiSkill" : "yuhun";
};
const fieldCandidates = computed(() => {
  const field = selectedField.value;
  if (!field) return [];
  if (field.kind === "single") {
    if (field.binding?.kind === "text")
      return c.value.draftGraph.value.nodes.filter(
        (node) =>
          node.type === "textNode" && !node.properties.meta?.assetNameOwnerId,
      );
    const library = expectedLibrary(field.binding);
    return c.value.draftGraph.value.nodes.filter(
      (node) =>
        node.type === "assetSelector" &&
        node.properties.assetLibrary === library,
    );
  }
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
  if (field.kind === "branch") return;
  selectedFieldId.value = field.id;
  const nodes = boundNodes(field);
  const node = nodes[nodes.length - 1];
  if (node) c.value.selectDraftNode(node.id);
  else c.value.selectedDraftNodeId.value = "";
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
    else if (field.binding) c.value.unbindTemplateField(field.binding);
    return;
  }
  if (field.kind === "single" && field.binding)
    c.value.bindTemplateField(field.binding, nodeId);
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
      <el-button @click="c.openCapture">保存当前画布为模板</el-button>
      <el-button @click="inputRef?.click()">导入模板</el-button>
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
            >{{ isBuiltinTeamTemplate(item.id) ? "内置模板" : "我的模板"
            }}{{ c.selectedId.value === item.id ? " · 默认" : "" }}</span
          >
        </button>
      </div>
      <div v-if="c.managedTemplate.value" class="template-detail">
        <TeamTemplatePreview :graph="c.managedTemplate.value.graph" />
        <div class="template-actions">
          <el-button type="primary" @click="c.setDefault(c.managerId.value)"
            >设为默认</el-button
          >
          <el-button @click="c.editManaged">编辑副本</el-button>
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
        <p class="template-hint">
          默认模板仅用于下一次阵容码导入。编辑副本后，点击“保存为模板”更新设计。
        </p>
      </div>
    </div>
  </el-dialog>

  <el-dialog
    class="onmyoji-flow-dialog"
    v-model="c.captureVisible.value"
    title="保存为阵容模板"
    width="min(1440px, 98vw)"
    destroy-on-close
    append-to-body
  >
    <el-input
      v-model="c.draftName.value"
      aria-label="模板名称"
      placeholder="模板名称"
      maxlength="80"
    />
    <p class="template-hint">
      左侧只描述阵容码可提供的数据。选中一个字段后，在右下选择它对应的画布节点；预览会高亮当前绑定。
    </p>
    <div class="template-authoring">
      <section class="template-model-panel">
        <h4>模板结构</h4>
        <p>结构只读；点击字段后在右侧完成绑定。</p>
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
              </button>
              <div v-if="field.children" class="template-tree-children">
                <template v-for="child in field.children" :key="child.id">
                  <button
                    type="button"
                    :class="{ active: selectedFieldId === child.id }"
                    @click="selectTemplateField(child)"
                  >
                    {{ child.label }}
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
      <section class="template-right-panel">
        <div class="template-panel-heading">
          <div>
            <h4>模板预览</h4>
            <p>点击预览中的元素可直接编辑其样式或固定范围。</p>
          </div>
        </div>
        <TeamTemplatePreview
          :graph="c.draftGraph.value"
          :selected-node-id="c.selectedDraftNodeId.value"
          @select="c.selectDraftNode"
        />
        <section class="template-inspector-panel">
          <template v-if="selectedField">
            <div class="template-panel-heading">
              <div>
                <h4>{{ selectedField.label }}</h4>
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
                  保存后，原型组会按此方向复制为式神
                  1–5，并保留组内的御魂、名称和装饰。
                </p>
              </template>
              <p v-else class="template-field-help">
                展开模式分别绑定式神 1–5，适合每个位置都有不同设计的画布。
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
                    : selectedFieldNodes[0]?.id || '__none__'
                "
                placeholder="选择画布节点"
                filterable
                @change="setSelectedFieldBinding"
              >
                <el-option label="不绑定" value="__none__" />
                <el-option
                  v-for="node in fieldCandidates"
                  :key="node.id"
                  :label="labelForNode(node) || node.type"
                  :value="node.id"
                />
              </el-select>
              <p class="template-field-help">
                不绑定表示该字段导入时不生成对应画布内容；固定内容需要在预览中单独指定。
              </p>
              <div
                v-if="
                  selectedField.kind === 'collection' &&
                  selectedFieldNodes.length
                "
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
                      !selectedNode.properties.templateBinding ||
                      selectedNode.properties.templateBinding.kind === 'hidden'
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
            </div>
          </template>
          <div
            v-if="!selectedField && !selectedNode"
            class="template-inspector-empty"
          >
            从左侧选择一个模板字段，或在预览中选择固定元素。
          </div>
        </section>
      </section>
    </div>
    <el-checkbox v-if="c.overwriteId.value" v-model="c.saveAsCopy.value"
      >另存为新模板</el-checkbox
    >
    <template #footer>
      <el-button @click="c.captureVisible.value = false">取消</el-button>
      <el-button type="primary" @click="c.saveCapture">保存模板</el-button>
    </template>
  </el-dialog>

  <el-dialog
    class="onmyoji-flow-dialog"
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
      <el-form-item v-if="selectedNode?.type === 'textNode'" label="固定文字">
        <el-input
          v-model="elementEditorDraft.textContent"
          type="textarea"
          :rows="3"
        />
      </el-form-item>
      <el-form-item v-if="selectedNode?.type === 'imageNode'" label="图片地址">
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
  grid-template-columns: minmax(190px, 0.65fr) minmax(480px, 1.75fr);
  gap: 16px;
  margin-top: 16px;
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
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 14px;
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
  justify-content: space-between;
  gap: 8px;
  align-items: flex-start;
}
.template-right-panel :deep(.template-preview) {
  margin: 0;
  min-height: 290px;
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
@media (max-width: 1040px) {
  .template-authoring {
    grid-template-columns: minmax(180px, 0.65fr) minmax(360px, 1.35fr);
  }
}
@media (max-width: 640px) {
  .template-manager {
    grid-template-columns: 1fr;
  }
  .template-list {
    max-height: 160px;
  }
  .template-authoring {
    grid-template-columns: 1fr;
  }
  .element-editor-grid {
    grid-template-columns: 1fr;
  }
}
</style>
