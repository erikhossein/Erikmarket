export function buildSellerQuestionOwnershipWhere(sellerId, questionId) {
  if (typeof sellerId !== "string" || !sellerId.trim()) throw new TypeError("A verified seller id is required");
  return {
    ...(typeof questionId === "string" && questionId ? { id: questionId } : {}),
    sellerId,
  };
}

export function buildSellerReviewOwnershipWhere(sellerId, reviewId) {
  if (typeof sellerId !== "string" || !sellerId.trim()) throw new TypeError("A verified seller id is required");
  return {
    ...(typeof reviewId === "string" && reviewId ? { id: reviewId } : {}),
    product: { sellerId },
  };
}
