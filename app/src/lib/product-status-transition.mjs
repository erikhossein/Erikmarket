export async function compareAndSwapProductStatus(
  tx,
  { productId, previousStatus, newStatus },
) {
  const changed = await tx.product.updateMany({
    where: { id: productId, status: previousStatus },
    data: { status: newStatus },
  });

  if (changed.count !== 1) {
    throw new Error("PRODUCT_STATUS_CONFLICT");
  }

  return tx.product.findUniqueOrThrow({
    where: { id: productId },
  });
}
