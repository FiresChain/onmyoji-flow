<script setup lang="ts">
import { useDialogs } from "@/ts/useDialogs";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";

const props = defineProps<{
  node: any;
}>();

const { openDialog } = useDialogs();
const logicFlowScope = useLogicFlowScope();

const handleOpenDialog = () => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;

  const currentData = node.properties?.property;
  openDialog("property", currentData, node, (updatedData) => {
    lf.setProperties(node.id, {
      ...node.properties,
      property: updatedData,
    });
  });
};
</script>

<template>
  <section class="property-section">
    <el-button class="flow-action" size="small" @click="handleOpenDialog"
      >设置属性</el-button
    >
  </section>
</template>
