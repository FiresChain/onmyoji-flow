// Build and layout comparison must identify the same bytes synchronously.
// Include the length so a cropped or replaced user image stays an edit.
export function artVersion(base64) {
  let hash = 2166136261;
  for (let i = 0; i < base64.length; i++) {
    hash = Math.imul(hash ^ base64.charCodeAt(i), 16777619);
  }
  return base64.length.toString(16) + "-" + (hash >>> 0).toString(16);
}
