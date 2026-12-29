import {
  computed,
  getCurrentInstance,
  inject,
  onBeforeUnmount,
  onMounted,
  ref,
} from "vue";
import { EventType } from "@logicflow/core";
import {
  normalizeNodeStyle,
  toContainerStyle,
  toTextStyle,
  type NodeStyle,
} from "./nodeStyle";

type PropsChangeHandler = (props: any, node: any) => void;

// A DOM property is available for hit testing but is not serialized into the
// exported SVG or the workspace. Ownership stays local to each rendered view.
const owner = Symbol("flow-node");
type NodeElement = Element & { [owner]?: string };

export function renderedNodeId(target: Element | null) {
  const node = target?.closest<NodeElement>(".lf-node");
  return node?.[owner];
}

export function useNodeAppearance(options?: {
  onPropsChange?: PropsChangeHandler;
}) {
  const view = getCurrentInstance();
  const getNode = inject("getNode") as (() => any) | undefined;
  const getGraph = inject("getGraph") as (() => any) | undefined;

  const style = ref<NodeStyle>(normalizeNodeStyle());

  const syncFromProps = (props?: any, node?: any) => {
    const target = props ?? node?.properties ?? {};
    // 优先使用 node 的实际尺寸，因为用户缩放时 node.width/height 会先更新
    const currentWidth = node?.width ?? target.width;
    const currentHeight = node?.height ?? target.height;

    style.value = normalizeNodeStyle(target.style, {
      width: currentWidth,
      height: currentHeight,
    });
    options?.onPropsChange?.(target, node);
  };

  let offChange: (() => void) | null = null;

  onMounted(() => {
    let node = getNode?.();
    const graph = getGraph?.();
    const root = view?.vnode.el;
    const element =
      root instanceof Element ? root.closest<NodeElement>(".lf-node") : null;
    if (element && node?.id) element[owner] = node.id;

    syncFromProps(node?.properties, node);

    const handler = (eventData: any) => {
      if (eventData.id === node?.id) {
        syncFromProps(eventData.properties, node);
      }
    };
    // LogicFlow can keep the Vue view by ID but replace its model on render.
    // Sync retained views too (theme, image, coordinates and label changes).
    const refresh = () => {
      const next = graph?.getNodeModelById?.(node?.id);
      if (next && node !== next) {
        node = next;
        syncFromProps(next.properties, next);
      }
    };
    graph?.eventCenter.on(EventType.NODE_PROPERTIES_CHANGE, handler);
    graph?.eventCenter.on(EventType.GRAPH_RENDERED, refresh);
    offChange = () => {
      if (element?.[owner] === node?.id && element) delete element[owner];
      graph?.eventCenter.off(EventType.NODE_PROPERTIES_CHANGE, handler);
      graph?.eventCenter.off(EventType.GRAPH_RENDERED, refresh);
    };
  });

  onBeforeUnmount(() => {
    offChange?.();
  });

  const containerStyle = computed(() => toContainerStyle(style.value));
  const textStyle = computed(() => toTextStyle(style.value));

  return {
    style,
    containerStyle,
    textStyle,
    syncFromProps,
  };
}
