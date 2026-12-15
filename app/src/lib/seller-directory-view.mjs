const SELLER_DIRECTORY_FIELDS = [
  "id", "storeName", "slug", "description", "status",
  "commissionRate", "rejectionReason", "createdAt", "updatedAt",
];

/**
 * Defense-in-depth projection for staff with seller-directory access.
 * Financial/bank fields must be served only by finance-authorized endpoints.
 */
export function projectSellerDirectoryRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const output = {};
  for (const field of SELLER_DIRECTORY_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(value, field)) output[field] = value[field];
  }
  if (value.user && typeof value.user === "object") {
    const user = {};
    for (const field of ["id", "name", "email", "phone", "status", "createdAt"]) {
      if (Object.prototype.hasOwnProperty.call(value.user, field)) user[field] = value.user[field];
    }
    output.user = user;
  }
  if (value._count && typeof value._count === "object") {
    output._count = {};
    for (const field of ["products", "orderItems", "payouts"]) {
      if (Object.prototype.hasOwnProperty.call(value._count, field)) output._count[field] = value._count[field];
    }
  }
  return output;
}
