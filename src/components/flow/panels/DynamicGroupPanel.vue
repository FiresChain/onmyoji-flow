<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import {
  createDefaultTeamCodeConfig,
  GROUP_META_VERSION,
  normalizeDynamicGroupMeta,
  type TeamCodePreferred,
} from "@/utils/graphSchema";

const props = defineProps<{
  node: any;
}>();
const logicFlowScope = useLogicFlowScope();

type DynamicGroupMeta = {
  groupKind: "team" | "shikigami";
  ruleEnabled: boolean;
  teamCode: {
    enabled: boolean;
    shortCode: string;
    longCode: string;
    preferred: TeamCodePreferred;
    label: string;
  };
};

const form = reactive<DynamicGroupMeta>({
  groupKind: "team",
  ruleEnabled: true,
  teamCode: createDefaultTeamCodeConfig(),
});

const syncFromNode = (node?: any) => {
  if (!node) return;
  const groupMeta = normalizeDynamicGroupMeta(node.properties?.groupMeta);
  form.groupKind = groupMeta.groupKind;
  form.ruleEnabled = groupMeta.ruleEnabled;
  Object.assign(
    form.teamCode,
    groupMeta.teamCode || createDefaultTeamCodeConfig(),
  );
};

const isTeamGroup = computed(() => form.groupKind === "team");

watch(
  () => props.node,
  (node) => {
    if (node) {
      syncFromNode(node);
    }
  },
  { immediate: true, deep: true },
);

const applyGroupMeta = () => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;
  const currentGroupMeta = normalizeDynamicGroupMeta(
    node.properties?.groupMeta,
  );
  const nextGroupMeta: Record<string, any> = {
    ...currentGroupMeta,
    version: GROUP_META_VERSION,
    groupKind: form.groupKind,
    ruleEnabled: form.ruleEnabled,
  };

  if (form.groupKind === "team") {
    nextGroupMeta.teamCode = {
      enabled: form.teamCode.enabled,
      shortCode: form.teamCode.shortCode.trim(),
      longCode: form.teamCode.longCode.trim(),
      preferred: form.teamCode.preferred,
      label: form.teamCode.label.trim(),
    };
  } else {
    delete nextGroupMeta.teamCode;
  }

  lf.setProperties(node.id, {
    ...(node.properties || {}),
    groupMeta: nextGroupMeta,
  });
};
</script>

<template>
  <section class="property-section">
    <h4 class="section-header">分组规则</h4>

    <div class="property-item property-item--inline">
      <div class="property-label">分组类型</div>
      <el-select
        popper-class="onmyoji-flow-popper"
        v-model="form.groupKind"
        size="small"
        aria-label="分组类型"
        @change="applyGroupMeta"
      >
        <el-option label="队伍组" value="team" />
        <el-option label="式神组" value="shikigami" />
      </el-select>
    </div>

    <div class="property-item property-item--inline">
      <div class="property-label">启用规则检查</div>
      <el-switch
        v-model="form.ruleEnabled"
        aria-label="启用规则检查"
        @change="applyGroupMeta"
      />
    </div>
  </section>

  <section v-if="isTeamGroup" class="property-section">
    <h4 class="section-header">阵容码复制</h4>

    <div class="property-item property-item--inline">
      <div class="property-label">启用复制</div>
      <el-switch
        v-model="form.teamCode.enabled"
        aria-label="启用复制"
        @change="applyGroupMeta"
      />
    </div>

    <div class="property-item property-item--inline">
      <div class="property-label">优先复制</div>
      <el-radio-group
        v-model="form.teamCode.preferred"
        size="small"
        aria-label="优先复制"
        @change="applyGroupMeta"
      >
        <el-radio-button label="long">长码</el-radio-button>
        <el-radio-button label="short">短码</el-radio-button>
      </el-radio-group>
    </div>

    <div class="property-item">
      <div class="property-label">长码</div>
      <el-input
        v-model="form.teamCode.longCode"
        type="textarea"
        aria-label="长码"
        :rows="3"
        placeholder="长期可用的完整阵容码"
        @blur="applyGroupMeta"
      />
    </div>

    <div class="property-item">
      <div class="property-label">短码</div>
      <el-input
        v-model="form.teamCode.shortCode"
        size="small"
        aria-label="短码"
        placeholder="短期有效的官方短码"
        @blur="applyGroupMeta"
      />
    </div>

    <div class="property-item">
      <div class="property-label">按钮文案</div>
      <el-input
        v-model="form.teamCode.label"
        size="small"
        aria-label="按钮文案"
        placeholder="默认：复制阵容码"
        @blur="applyGroupMeta"
      />
    </div>
  </section>
</template>
