export function filterAdminNotifications(items, filter = "all") {
  if (!Array.isArray(items)) return [];
  if (filter !== "unread") return items;
  return items.filter((item) => item && typeof item === "object" && !item.readAt);
}
