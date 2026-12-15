export function getInternalNotificationHref(href) {
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) return null;
  if (href.includes("\\") || /[\u0000-\u001f]/.test(href)) return null;
  return href;
}
