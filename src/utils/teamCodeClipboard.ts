// Browsers can expose the same screenshot through both lists. Use one source
// and take the File objects synchronously while the paste event is active.
export function pastedTeamImages(data: DataTransfer): File[] {
  const files = Array.from(data.files ?? []).filter((file) =>
    file.type.startsWith("image/"),
  );
  if (files.length) return files;
  return Array.from(data.items ?? [])
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

// Called only by an explicit clipboard button click. A copied web image may
// also include unrelated text, so only prefer text if it is a team code.
export async function readTeamCodeClipboard(): Promise<string | File[]> {
  if (!navigator.clipboard?.read) {
    throw new Error("浏览器不支持读取剪贴板，请直接粘贴截图或选择图片");
  }
  let items: ClipboardItem[];
  try {
    items = await navigator.clipboard.read();
  } catch {
    throw new Error("无法读取剪贴板，请直接粘贴截图或选择图片");
  }
  for (const item of items) {
    if (!item.types.includes("text/plain")) continue;
    const text = (await (await item.getType("text/plain")).text()).trim();
    if (text.startsWith("#TA#") && text.length > 4) return text;
  }
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith("image/"));
    if (!type) continue;
    const blob = await item.getType(type);
    files.push(new File([blob], `剪贴板图片 ${files.length + 1}`, { type }));
  }
  if (!files.length) throw new Error("剪贴板中没有阵容码或二维码图片");
  return files;
}
