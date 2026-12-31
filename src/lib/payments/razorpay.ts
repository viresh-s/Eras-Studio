import crypto from 'node:crypto';

export type PaidSubscriptionPlan = 'lite' | 'pro';
export type SubscriptionPlanTier = 'free' | PaidSubscriptionPlan;

export interface SubscriptionPlanSpec {
  id: SubscriptionPlanTier;
  label: string;
  amountPaise: number;
  displayPriceInr: string;
  currency: 'INR';
  isPremium: boolean;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanTier, SubscriptionPlanSpec> = {
  free: {
    id: 'free',
    label: 'Free',
    amountPaise: 0,
    displayPriceInr: '₹0',
    currency: 'INR',
    isPremium: false,
  },
  lite: {
    id: 'lite',
    label: 'Lite',
    amountPaise: 49900,
    displayPriceInr: '₹499',
    currency: 'INR',
    isPremium: false,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    amountPaise: 99900,
    displayPriceInr: '₹999',
    currency: 'INR',
    isPremium: true,
  },
};

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: string;
  notes?: Record<string, string>;
}

export interface RazorpayPaymentResponse {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed' | string;
  captured?: boolean;
  notes?: Record<string, string>;
  error_description?: string | null;
}

export function isPaidSubscriptionPlan(plan: string): plan is PaidSubscriptionPlan {
  return plan === 'lite' || plan === 'pro';
}

export function getPlanAmountPaise(plan: PaidSubscriptionPlan): number {
  return SUBSCRIPTION_PLANS[plan].amountPaise;
}

export function calculateSubscriptionPeriodEnd(from: Date = new Date()): string {
  const next = new Date(from.getTime());
  next.setUTCDate(next.getUTCDate() + 30);
  return next.toISOString();
}

function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  if (!expectedHex || !actualHex) return false;
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanActual = actualHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(cleanActual) || cleanExpected.length !== cleanActual.length) {
    return false;
  }
  const expectedBuf = Buffer.from(cleanExpected, 'hex');
  const actualBuf = Buffer.from(cleanActual, 'hex');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies the checkout payment signature using constant-time HMAC-SHA256 comparison.
 */
export function verifyRazorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

/**
 * Verifies the raw Razorpay webhook payload using X-Razorpay-Signature and webhook secret.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string
): boolean {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

export function buildRazorpayBasicAuth(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

export interface OrderPaymentValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates that Razorpay's authoritative order and payment objects match the expected user,
 * requested tier, order ID, currency, and exact INR amount.
 */
export function validateOrderAndPaymentMatch(params: {
  userId: string;
  targetPlan: PaidSubscriptionPlan;
  orderId: string;
  order: RazorpayOrderResponse;
  payment: RazorpayPaymentResponse;
}): OrderPaymentValidationResult {
  const { userId, targetPlan, orderId, order, payment } = params;
  const expectedAmount = getPlanAmountPaise(targetPlan);

  if (order.id !== orderId) {
    return { valid: false, error: 'Order identifier mismatch with payment gateway.' };
  }

  if (order.notes?.userId && order.notes.userId !== userId) {
    return { valid: false, error: 'Payment order belongs to a different account.' };
  }

  if (order.notes?.targetPlan && order.notes.targetPlan !== targetPlan) {
    return {
      valid: false,
      error: `Payment order was created for '${order.notes.targetPlan}', not '${targetPlan}'.`,
    };
  }

  if (order.amount !== expectedAmount || order.currency !== 'INR') {
    return { valid: false, error: 'Payment order amount or currency does not match selected plan.' };
  }

  if (payment.order_id !== orderId) {
    return { valid: false, error: 'Payment does not belong to the verified order.' };
  }

  if (payment.amount !== expectedAmount || payment.currency !== 'INR') {
    return { valid: false, error: 'Captured payment amount does not match selected plan.' };
  }

  if (payment.status !== 'captured' && payment.status !== 'authorized') {
    return {
      valid: false,
      error: `Payment has not completed (status: ${payment.status}).`,
    };
  }

  return { valid: true };
}

export async function fetchRazorpayOrder(
  orderId: string,
  keyId: string,
  keySecret: string
): Promise<RazorpayOrderResponse> {
  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: {
      Authorization: buildRazorpayBasicAuth(keyId, keySecret),
    },
    cache: 'no-store',
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || 'Failed to verify Razorpay order status.');
  }
  return data as RazorpayOrderResponse;
}

export async function fetchRazorpayPayment(
  paymentId: string,
  keyId: string,
  keySecret: string
): Promise<RazorpayPaymentResponse> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: {
      Authorization: buildRazorpayBasicAuth(keyId, keySecret),
    },
    cache: 'no-store',
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || 'Failed to verify Razorpay payment details.');
  }
  return data as RazorpayPaymentResponse;
}

export async function captureRazorpayPayment(
  paymentId: string,
  amountPaise: number,
  keyId: string,
  keySecret: string
): Promise<RazorpayPaymentResponse> {
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: buildRazorpayBasicAuth(keyId, keySecret),
      },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR' }),
      cache: 'no-store',
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.description || 'Failed to capture authorized payment.');
  }
  return data as RazorpayPaymentResponse;
}
