export interface SellerPayoutBalanceInput {
  earnedGross: string | number;
  refunds: string | number;
  pending: string | number;
  approved: string | number;
  paid: string | number;
}

export interface SellerPayoutBalance {
  earned: string;
  pending: string;
  approved: string;
  paid: string;
  reserved: string;
  available: string;
}

export function calculateSellerPayoutBalance(input: SellerPayoutBalanceInput): SellerPayoutBalance | null;
