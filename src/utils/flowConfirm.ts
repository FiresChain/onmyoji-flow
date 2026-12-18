import { ElMessageBox } from "element-plus";

interface FlowConfirmation {
  title: string;
  message: string;
  action: string;
  cancel: string;
  destructive?: boolean;
}

// Message boxes mount outside the editor. Scope the theme to this instance.
export function confirmFlowAction(options: FlowConfirmation) {
  return ElMessageBox.confirm(options.message, options.title, {
    customClass: "onmyoji-flow-dialog flow-confirm",
    confirmButtonText: options.action,
    cancelButtonText: options.cancel,
    confirmButtonType: options.destructive ? "danger" : "primary",
    autofocus: !options.destructive,
  });
}
