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

export function pastedTeamInputs(data: DataTransfer): (string | File)[] {
  const text = data.getData("text/plain").trim();
  return text.startsWith("#TA#") && text.length > 4
    ? [text]
    : pastedTeamImages(data);
}

async function readClipboardItems() {
  if (!navigator.clipboard?.read) {
    throw new Error("浏览器不支持读取剪贴板，请直接粘贴截图或选择图片");
  }
  try {
    return await navigator.clipboard.read();
  } catch {
    throw new Error("无法读取剪贴板，请直接粘贴截图或选择图片");
  }
}

async function clipboardImages(items: ClipboardItem[]) {
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith("image/"));
    if (!type) continue;
    const blob = await item.getType(type);
    files.push(new File([blob], `剪贴板图片 ${files.length + 1}`, { type }));
  }
  return files;
}

// An explicit cover replacement never reads other clipboard formats or
// interprets the selected image as a team code.
export async function readClipboardImages() {
  return clipboardImages(await readClipboardItems());
}

// A copied web image may also include unrelated text. Only prefer a team code.
export async function readTeamCodeClipboard(): Promise<string | File[]> {
  const items = await readClipboardItems();
  for (const item of items) {
    if (!item.types.includes("text/plain")) continue;
    const text = (await (await item.getType("text/plain")).text()).trim();
    if (text.startsWith("#TA#") && text.length > 4) return text;
  }
  const files = await clipboardImages(items);
  if (!files.length) throw new Error("剪贴板中没有阵容码或二维码图片");
  return files;
}

// Only inspect the envelope locally. The API remains responsible for validating
// the formation. Never forward arbitrary QR text (URLs, payment codes, etc.).
const maxTeamCodeLength = 4 + Math.ceil((1024 * 1024) / 3) * 4;
export function looksLikeTeamCode(text: string) {
  if (
    !text.startsWith("#TA#") ||
    text.length < 20 ||
    text.length > maxTeamCodeLength
  )
    return false;
  const payload = text.slice(4).replace(/-/g, "+").replace(/_/g, "/");
  if (
    !/^[a-zA-Z0-9+/]+={0,2}$/.test(payload) ||
    payload.replace(/=+$/, "").length % 4 === 1
  )
    return false;
  const header = atob(payload.slice(0, 4));
  const cmf = header.charCodeAt(0);
  return (
    (cmf & 15) === 8 &&
    cmf <= 120 &&
    (cmf * 256 + header.charCodeAt(1)) % 31 === 0
  );
}
