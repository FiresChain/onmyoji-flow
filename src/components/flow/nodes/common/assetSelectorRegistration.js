import { VueNodeView } from "@logicflow/vue-node-registry";
import AssetSelectorNode from "./AssetSelectorNode.vue";

// The registry mounts Vue once per view. A separate view class makes a saved
// image → selector conversion remount its component even when the ID is kept.
class AssetSelectorView extends VueNodeView {}

export const assetSelectorRegistration = {
  type: "assetSelector",
  component: AssetSelectorNode,
  view: AssetSelectorView,
};
