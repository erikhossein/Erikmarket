function readValue(item, keys, fallback = "") {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && value !== "") return String(value);
  }
  return fallback;
}

export function filterOrders(orders, search = "", statusFilter = "ALL", itemsField = "items") {
  if (!Array.isArray(orders)) return [];
  const query = String(search).trim().toLocaleLowerCase("fa");
  return orders.filter((order, index) => {
    if (!order || typeof order !== "object" || Array.isArray(order)) return false;
    const number = readValue(order, ["orderNumber", "number", "code"], "#" + (index + 1));
    const status = readValue(order, ["status", "orderStatus"], "نامشخص");
    const items = Array.isArray(order[itemsField]) ? order[itemsField] : [];
    const searchable = [number, status, ...items.map((item) =>
      readValue(item, ["productName", "name", "title"])
    )].join(" ").toLocaleLowerCase("fa");
    return (statusFilter === "ALL" || status === statusFilter) && searchable.includes(query);
  });
}
