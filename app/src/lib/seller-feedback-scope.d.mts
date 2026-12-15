export function buildSellerQuestionOwnershipWhere(sellerId: string, questionId?: string): {
  id?: string;
  sellerId: string;
};

export function buildSellerReviewOwnershipWhere(sellerId: string, reviewId?: string): {
  id?: string;
  product: { sellerId: string };
};
