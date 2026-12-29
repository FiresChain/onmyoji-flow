import { useProblemSink } from "./useEditorProblems";

// Keep the command interface shared by the standalone and embedded editors.
// Feedback stays in the originating editor, never in a body-level toast.
export function useGlobalMessage() {
  const sink = useProblemSink();
  return { showMessage: sink?.showMessage ?? (() => {}) };
}
