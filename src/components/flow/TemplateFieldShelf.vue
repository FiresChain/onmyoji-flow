<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { EventType } from "@logicflow/core";
import iconEllipse from "@/assets/component-icons/ellipse.svg";
import iconImage from "@/assets/component-icons/image.svg";
import iconText from "@/assets/component-icons/text.svg";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import {
  TEAM_FIELD_SLOTS,
  teamFieldGroupLabel,
} from "@/utils/templateFieldAuthoring";
import {
  addTemplateFieldNodes,
  createTemplateFieldNode,
  findPlacedAsset,
  memberCombination,
  placedTemplateFieldIds,
} from "@/utils/templateFieldNodes";
import { templateFields, type TemplateField } from "@/utils/templateFields";

const emit = defineEmits<{ located: [nodeId: string] }>();
const logicFlowScope = useLogicFlowScope();
const activeSlot = ref<number | null>(null);
const fields = computed(() => templateFields(activeSlot.value));
const status = ref("");
const placedFieldIds = shallowRef<Record<string, string[]>>({});
const lastLocated = new Map<string, string>();
let removeMemberDropListeners: (() => void) | undefined;
let removePlacementListeners: (() => void) | undefined;
const fieldIcons = {
  assetSelector: iconEllipse,
  imageNode: iconImage,
  textNode: iconText,
};

function selectSlot(slot: number | null) {
  activeSlot.value = slot;
  status.value = "";
  refreshPlacedFields();
}

function refreshPlacedFields() {
  const lf = getLogicFlowInstance(logicFlowScope);
  placedFieldIds.value = lf ? placedTemplateFieldIds(lf, fields.value) : {};
}

onMounted(() => {
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf) return;
  let queued = false;
  let active = true;
  const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (active) refreshPlacedFields();
    });
  };
  const changes = [
    EventType.NODE_ADD,
    EventType.NODE_DND_ADD,
    EventType.NODE_DELETE,
    EventType.NODE_PROPERTIES_DELETE,
    EventType.HISTORY_CHANGE,
  ].join(",");
  const onPropertiesChange = ({ keys }: { keys?: string[] }) => {
    if (
      !keys ||
      keys.some(
        (key) =>
          key === "templateBinding" || key.startsWith("templateBinding."),
      )
    )
      schedule();
  };
  const onRender = () => {
    lastLocated.clear();
    status.value = "";
    schedule();
  };
  lf.on(changes, schedule);
  lf.on(EventType.NODE_PROPERTIES_CHANGE, onPropertiesChange);
  lf.on(EventType.GRAPH_RENDERED, onRender);
  refreshPlacedFields();
  removePlacementListeners = () => {
    active = false;
    lf.off(changes, schedule);
    lf.off(EventType.NODE_PROPERTIES_CHANGE, onPropertiesChange);
    lf.off(EventType.GRAPH_RENDERED, onRender);
  };
});

function locateField(field: TemplateField) {
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf) return;
  const locations = placedTemplateFieldIds(lf, [field])[field.id];
  if (!locations?.length) {
    refreshPlacedFields();
    return;
  }
  const key = `${activeSlot.value}:${field.id}`;
  const previous = lastLocated.get(key);
  const index =
    ((previous ? locations.indexOf(previous) : -1) + 1) % locations.length;
  const id = locations[index];
  lastLocated.set(key, id);
  lf.selectElementById(id, false, false);
  lf.focusOn(id);
  const position =
    locations.length > 1
      ? `（第 ${index + 1} 个，共 ${locations.length} 个）`
      : "";
  const hidden = lf.getNodeModelById(id)?.properties?.meta?.visible === false;
  status.value = `已定位${field.label}${position}。${hidden ? "此节点已隐藏。" : ""}`;
  emit("located", id);
}

function startFieldDrag(event: MouseEvent, field: TemplateField) {
  if (event.button !== 0) return;
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf) return;
  status.value = "";
  if (findPlacedAsset(lf, field.binding)) {
    status.value = "该资源已在画布上，点击可定位。";
    return;
  }
  lf.dnd.startDrag(createTemplateFieldNode(field, activeSlot.value));
}

function addField(field: TemplateField) {
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf) return;
  const existing = findPlacedAsset(lf, field.binding);
  if (existing) {
    lf.selectElementById(existing.id, false, false);
    lf.focusOn(existing.id);
    status.value = `已定位${teamFieldGroupLabel(activeSlot.value)}的${field.label}。`;
    emit("located", existing.id);
    return;
  }
  const [node] = addTemplateFieldNodes(lf, [
    { x: 0, y: 0, ...createTemplateFieldNode(field, activeSlot.value) },
  ]);
  if (node) {
    lf.selectElementById(node.id, false, false);
    status.value = `已添加${field.label}。`;
    emit("located", node.id);
  }
}

function addMember(slot: number, dropPoint?: { x: number; y: number }) {
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf) return;
  const members = memberCombination(slot);
  if (
    members.some(({ properties }) =>
      findPlacedAsset(lf, properties.templateBinding),
    )
  ) {
    status.value = "此槽位已有资源，可继续添加单个字段。";
    return;
  }
  const added = addTemplateFieldNodes(lf, members, dropPoint);
  added.forEach((node, index) =>
    lf.selectElementById(node.id, index > 0, false),
  );
  if (added.length)
    status.value = `已插入${teamFieldGroupLabel(slot)}。点空白处可退出多选。`;
}

function stopMemberDrag() {
  removeMemberDropListeners?.();
  removeMemberDropListeners = undefined;
}

function startMemberDrag(event: DragEvent) {
  const lf = getLogicFlowInstance(logicFlowScope);
  const slot = activeSlot.value;
  if (!lf || !slot || !event.dataTransfer) {
    event.preventDefault();
    return;
  }
  stopMemberDrag();
  const container: HTMLElement = lf.container;
  const isCanvasTarget = ({ target }: DragEvent) =>
    target instanceof Element && !!target.closest(".lf-canvas-overlay");
  const allowDrop = (dragEvent: DragEvent) => {
    if (!isCanvasTarget(dragEvent)) return;
    dragEvent.preventDefault();
    if (dragEvent.dataTransfer) dragEvent.dataTransfer.dropEffect = "copy";
  };
  const drop = (dropEvent: DragEvent) => {
    if (!isCanvasTarget(dropEvent)) return;
    dropEvent.preventDefault();
    stopMemberDrag();
    addMember(slot, { x: dropEvent.clientX, y: dropEvent.clientY });
  };
  container.addEventListener("dragover", allowDrop);
  container.addEventListener("drop", drop);
  removeMemberDropListeners = () => {
    container.removeEventListener("dragover", allowDrop);
    container.removeEventListener("drop", drop);
  };
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("application/x-onmyoji-flow-member", String(slot));
}

onBeforeUnmount(() => {
  stopMemberDrag();
  removePlacementListeners?.();
});
</script>

<template>
  <section class="template-field-shelf" aria-label="阵容字段库">
    <div class="slot-options" role="group" aria-label="阵容槽位">
      <button
        v-for="slot in TEAM_FIELD_SLOTS"
        :key="slot ?? 'team'"
        type="button"
        :aria-pressed="activeSlot === slot"
        @click="selectSlot(slot)"
      >
        {{ teamFieldGroupLabel(slot) }}
      </button>
    </div>
    <button
      v-if="activeSlot"
      class="member-insert"
      type="button"
      draggable="true"
      @click="addMember(activeSlot)"
      @dragstart="startMemberDrag"
      @dragend="stopMemberDrag"
    >
      插入成员组合
    </button>
    <p class="field-status" role="status">
      {{ status || "拖到画布或点击添加" }}
    </p>
    <ul
      class="field-list"
      :aria-label="`${teamFieldGroupLabel(activeSlot)}字段`"
    >
      <li v-for="field in fields" :key="field.id">
        <button
          class="field-button"
          type="button"
          :aria-label="`添加${field.label}`"
          @mousedown="startFieldDrag($event, field)"
          @click="addField(field)"
        >
          <img :src="fieldIcons[field.type]" alt="" draggable="false" />
          <span class="field-text">
            <span>{{ field.label }}</span>
            <small v-if="field.sample !== field.label">{{
              field.sample
            }}</small>
          </span>
          <span class="field-add" aria-hidden="true">+</span>
        </button>
        <button
          v-if="placedFieldIds[field.id]?.length"
          class="field-locate"
          type="button"
          :aria-label="`定位${field.label}`"
          :title="`已放置 ${placedFieldIds[field.id].length} 个`"
          @click="locateField(field)"
        >
          定位<span v-if="placedFieldIds[field.id].length > 1">
            {{ placedFieldIds[field.id].length }}
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.template-field-shelf {
  font-size: 13px;
}

.slot-options {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}

button {
  box-sizing: border-box;
  min-height: 32px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fff;
  color: #303133;
  font: inherit;
  cursor: pointer;
}

button:hover,
button[aria-pressed="true"] {
  border-color: #a0cfff;
  background: #ecf5ff;
  color: #17579a;
}

button:focus-visible {
  outline: 2px solid #409eff;
  outline-offset: -2px;
}

.slot-options button {
  padding: 3px 2px;
  white-space: nowrap;
}

.member-insert {
  width: 100%;
  min-height: 36px;
  margin-top: 8px;
  border-color: #a0cfff;
  color: #17579a;
  font-weight: 600;
  cursor: grab;
  user-select: none;
}

.member-insert:active {
  cursor: grabbing;
}

.field-status {
  margin: 8px 0 6px;
  color: #606266;
  font-size: 12px;
}

.field-list {
  display: grid;
  gap: 4px;
  padding: 0;
  margin: 0 0 8px;
  list-style: none;
}

.field-list li {
  display: flex;
  gap: 4px;
}

.field-button {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  min-height: 38px;
  gap: 8px;
  padding: 5px 8px;
  text-align: left;
  user-select: none;
}

.field-button img {
  width: 16px;
  height: 16px;
  flex: none;
}

.field-text {
  display: grid;
  flex: 1;
  min-width: 0;
}

.field-text small {
  overflow: hidden;
  color: #606266;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.field-add {
  color: #35618d;
}

.field-locate {
  flex: none;
  min-width: 44px;
  padding: 4px 6px;
  color: #35618d;
  font-size: 12px;
}

@media (pointer: coarse) {
  button {
    min-height: 44px;
  }
}
</style>
