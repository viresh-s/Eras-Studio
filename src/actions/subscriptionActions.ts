'use server';

import { createClient as createServerClient } from '@/lib/supabase/server';
import { securityLogger } from '@/lib/security/logger';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { sanitizeClientError } from '@/lib/security/validators';
import {
  buildRazorpayBasicAuth,
  captureRazorpayPayment,
  fetchRazorpayOrder,
  fetchRazorpayPayment,
  getPlanAmountPaise,
  isPaidSubscriptionPlan,
  validateOrderAndPaymentMatch,
  verifyRazorpayCheckoutSignature,
} from '@/lib/payments/razorpay';
import {
  applyProfilePlanTier,
  fulfillVerifiedSubscriptionPayment,
  recordCreatedRazorpayOrder,
  revalidateSubscriptionPaths,
} from '@/lib/payments/subscriptionFulfillment';

export type PlanTier = 'free' | 'lite' | 'pro';

export interface RazorpayPaymentProof {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

/**
 * Creates an authorized server-side Razorpay order with immutable pricing and logs it to the ledger.
 */
export async function createRazorpayOrderAction(targetPlan: 'lite' | 'pro'): Promise<{
  success: boolean;
  orderId?: string;
  amount?: number;
  currency?: string;
  error?: string;
}> {
  try {
    if (!isPaidSubscriptionPlan(targetPlan)) {
      return { success: false, error: 'Invalid subscription tier selected.' };
    }

    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'User is not authenticated.' };
    }

    const rate = checkRateLimit(`rzp_order_${user.id}`, {
      maxRequests: 10,
      windowSeconds: 60,
    });
    if (!rate.allowed) {
      return {
        success: false,
        error: `Too many checkout attempts. Please wait ${rate.retryAfterSeconds} second(s) and try again.`,
      };
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return {
        success: false,
        error: 'Razorpay payment gateway credentials are not configured.',
      };
    }

    const amountInPaise = getPlanAmountPaise(targetPlan);
    const receipt = `sub_${user.id.slice(0, 8)}_${Date.now()}`;

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: buildRazorpayBasicAuth(keyId, keySecret),
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
        notes: {
          userId: user.id,
          targetPlan,
        },
      }),
      cache: 'no-store',
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        error: data?.error?.description || 'Failed to initialize payment order with gateway.',
      };
    }

    await recordCreatedRazorpayOrder({
      userId: user.id,
      plan: targetPlan,
      orderId: data.id,
      amountPaise: data.amount,
      receipt,
    });

    return {
      success: true,
      orderId: data.id,
      amount: data.amount,
      currency: data.currency,
    };
  } catch (error: unknown) {
    console.error('[createRazorpayOrderAction] Error:', error);
    return {
      success: false,
      error: sanitizeClientError(error, 'Failed to create payment order.'),
    };
  }
}

/**
 * Verifies Razorpay signature + authoritative gateway order/payment state + ledger idempotency
 * before updating the user's subscription tier.
 */
export async function upgradeUserPlanAction(
  targetPlan: PlanTier,
  proof?: RazorpayPaymentProof | string
): Promise<{
  success: boolean;
  plan?: PlanTier;
  error?: string;
}> {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'User is not authenticated.' };
    }

    if (targetPlan === 'free') {
      const downgradeResult = await applyProfilePlanTier({
        userId: user.id,
        plan: 'free',
        subscriptionStatus: 'cancelled',
        periodEnd: null,
      });

      if (!downgradeResult.success) {
        return {
          success: false,
          error: downgradeResult.error || 'Failed to update subscription tier.',
        };
      }

      securityLogger.info('SUBSCRIPTION_TIER_UPDATED', {
        userId: user.id,
        plan: 'free',
        source: 'checkout',
      });
      revalidateSubscriptionPaths();
      return { success: true, plan: 'free' };
    }

    if (!isPaidSubscriptionPlan(targetPlan)) {
      return { success: false, error: 'Invalid subscription tier selected.' };
    }

    const paymentProof: RazorpayPaymentProof | null =
      typeof proof === 'string'
        ? { razorpay_payment_id: proof }
        : proof || null;

    if (
      !paymentProof?.razorpay_order_id ||
      !paymentProof?.razorpay_payment_id ||
      !paymentProof?.razorpay_signature
    ) {
      securityLogger.alert('PAYMENT_PROOF_MISSING', { userId: user.id, targetPlan });
      return {
        success: false,
        error: 'Paid tier activation requires verified payment confirmation from gateway.',
      };
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      securityLogger.alert('PAYMENT_SECRET_MISSING', { userId: user.id, targetPlan });
      return {
        success: false,
        error: 'Payment verification gateway is not configured on the server.',
      };
    }

    const validSignature = verifyRazorpayCheckoutSignature(
      paymentProof.razorpay_order_id,
      paymentProof.razorpay_payment_id,
      paymentProof.razorpay_signature,
      keySecret
    );

    if (!validSignature) {
      securityLogger.alert('PAYMENT_SIGNATURE_TAMPER_ATTEMPT', {
        userId: user.id,
        targetPlan,
        orderId: paymentProof.razorpay_order_id,
      });
      return {
        success: false,
        error: 'Untrusted payment payload: Cryptographic signature mismatch.',
      };
    }

    // Authoritative Razorpay server-to-server check prevents cross-plan / cross-user reuse
    const [order, initialPayment] = await Promise.all([
      fetchRazorpayOrder(paymentProof.razorpay_order_id, keyId, keySecret),
      fetchRazorpayPayment(paymentProof.razorpay_payment_id, keyId, keySecret),
    ]);

    const validation = validateOrderAndPaymentMatch({
      userId: user.id,
      targetPlan,
      orderId: paymentProof.razorpay_order_id,
      order,
      payment: initialPayment,
    });

    if (!validation.valid) {
      securityLogger.alert('PAYMENT_ORDER_VERIFICATION_FAILED', {
        userId: user.id,
        targetPlan,
        orderId: paymentProof.razorpay_order_id,
        paymentId: paymentProof.razorpay_payment_id,
        reason: validation.error,
      });
      return {
        success: false,
        error: validation.error || 'Payment verification failed with gateway.',
      };
    }

    let finalPayment = initialPayment;
    if (finalPayment.status === 'authorized') {
      finalPayment = await captureRazorpayPayment(
        finalPayment.id,
        getPlanAmountPaise(targetPlan),
        keyId,
        keySecret
      );
      if (finalPayment.status !== 'captured') {
        return {
          success: false,
          error: 'Payment authorization could not be captured. Please contact support.',
        };
      }
    }

    const fulfillment = await fulfillVerifiedSubscriptionPayment({
      userId: user.id,
      plan: targetPlan,
      orderId: paymentProof.razorpay_order_id,
      paymentId: paymentProof.razorpay_payment_id,
      signature: paymentProof.razorpay_signature,
      amountPaise: finalPayment.amount,
      source: 'checkout',
      metadata: {
        gatewayStatus: finalPayment.status,
        orderStatus: order.status,
      },
    });

    if (!fulfillment.success) {
      return {
        success: false,
        error: fulfillment.error || 'Failed to activate subscription tier.',
      };
    }

    return {
      success: true,
      plan: targetPlan,
    };
  } catch (error: unknown) {
    console.error('upgradeUserPlanAction error:', error);
    return {
      success: false,
      error: sanitizeClientError(error, 'Failed to update subscription tier.'),
    };
  }
}
