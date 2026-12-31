import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { securityLogger } from '@/lib/security/logger';
import type { Json } from '@/lib/supabase/types';
import {
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPeriodEnd,
  type PaidSubscriptionPlan,
  type SubscriptionPlanTier,
} from './razorpay';

function isMissingRelationOrColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('subscription_payments'))
  );
}

export function revalidateSubscriptionPaths() {
  try {
    revalidatePath('/subscription');
    revalidatePath('/cor');
    revalidatePath('/portfolio');
    revalidatePath('/profile');
    revalidatePath('/settings');
    revalidatePath('/discovery');
    revalidatePath('/admin/subscriptions');
  } catch {
    // Revalidation can throw outside a Next.js request context (e.g. unit tests)
  }
}

/**
 * Records a newly initialized Razorpay order in the ledger before checkout opens.
 */
export async function recordCreatedRazorpayOrder(params: {
  userId: string;
  plan: PaidSubscriptionPlan;
  orderId: string;
  amountPaise: number;
  receipt?: string;
}) {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  const { error } = await admin.from('subscription_payments').insert({
    user_id: params.userId,
    plan: params.plan,
    razorpay_order_id: params.orderId,
    amount_paise: params.amountPaise,
    currency: 'INR',
    status: 'created',
    source: 'checkout',
    metadata: params.receipt ? ({ receipt: params.receipt } as Json) : ({} as Json),
  });

  if (error && !isMissingRelationOrColumnError(error)) {
    console.warn('[recordCreatedRazorpayOrder] Warning:', error.message);
  }
}

/**
 * Updates the user's profile tier, gracefully falling back if optional tracking columns
 * have not been migrated yet.
 */
export async function applyProfilePlanTier(params: {
  userId: string;
  plan: SubscriptionPlanTier;
  subscriptionStatus: 'active' | 'cancelled' | 'refunded';
  periodEnd?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return { success: false, error: 'Database admin client is not configured.' };
  }

  const isPremium = SUBSCRIPTION_PLANS[params.plan].isPremium;
  const { error } = await admin
    .from('profiles')
    .update({
      plan: params.plan,
      is_premium: isPremium,
      subscription_status: params.subscriptionStatus,
      subscription_period_end: params.periodEnd ?? null,
    })
    .eq('id', params.userId);

  if (error && isMissingRelationOrColumnError(error)) {
    const fallback = await admin
      .from('profiles')
      .update({
        plan: params.plan,
        is_premium: isPremium,
      })
      .eq('id', params.userId);

    if (fallback.error) {
      return { success: false, error: fallback.error.message };
    }
    return { success: true };
  }

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

/**
 * Validates idempotency against subscription_payments and fulfills a verified paid upgrade.
 */
export async function fulfillVerifiedSubscriptionPayment(params: {
  userId: string;
  plan: PaidSubscriptionPlan;
  orderId: string;
  paymentId: string;
  signature?: string;
  amountPaise: number;
  source: 'checkout' | 'webhook';
  metadata?: Record<string, unknown>;
}): Promise<{ success: boolean; alreadyFulfilled?: boolean; error?: string }> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return { success: false, error: 'Database admin client is not configured.' };
  }

  const { userId, plan, orderId, paymentId, signature, amountPaise, source, metadata } = params;

  // Replay & ownership check via payment ledger (when migration is present)
  const { data: existingByPayment, error: lookupPaymentError } = await admin
    .from('subscription_payments')
    .select('id, user_id, plan, razorpay_order_id, razorpay_payment_id, status')
    .eq('razorpay_payment_id', paymentId)
    .maybeSingle();

  if (lookupPaymentError && !isMissingRelationOrColumnError(lookupPaymentError)) {
    return { success: false, error: 'Unable to verify payment ledger state.' };
  }

  if (existingByPayment) {
    if (
      existingByPayment.user_id !== userId ||
      existingByPayment.razorpay_order_id !== orderId ||
      existingByPayment.plan !== plan
    ) {
      securityLogger.alert('PAYMENT_REPLAY_ATTEMPT', {
        userId,
        plan,
        orderId,
        paymentId,
        existingUserId: existingByPayment.user_id,
      });
      return {
        success: false,
        error: 'Payment proof has already been redeemed on another order or account.',
      };
    }

    if (existingByPayment.status === 'captured') {
      // Idempotent retry: make sure profile matches the already-verified paid plan
      const synced = await applyProfilePlanTier({
        userId,
        plan,
        subscriptionStatus: 'active',
        periodEnd: calculateSubscriptionPeriodEnd(),
      });
      if (!synced.success) {
        return synced;
      }
      revalidateSubscriptionPaths();
      return { success: true, alreadyFulfilled: true };
    }
  }

  const { data: existingByOrder, error: lookupOrderError } = await admin
    .from('subscription_payments')
    .select('id, user_id, plan, amount_paise, status')
    .eq('razorpay_order_id', orderId)
    .maybeSingle();

  if (lookupOrderError && !isMissingRelationOrColumnError(lookupOrderError)) {
    return { success: false, error: 'Unable to verify order ledger state.' };
  }

  if (existingByOrder) {
    if (existingByOrder.user_id !== userId || existingByOrder.plan !== plan) {
      securityLogger.alert('PAYMENT_ORDER_MISMATCH', {
        userId,
        plan,
        orderId,
        existingUserId: existingByOrder.user_id,
        existingPlan: existingByOrder.plan,
      });
      return { success: false, error: 'Payment order does not match this user or tier.' };
    }
  }

  const nowIso = new Date().toISOString();
  const { error: upsertError } = await admin.from('subscription_payments').upsert(
    {
      user_id: userId,
      plan,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature ?? null,
      amount_paise: amountPaise,
      currency: 'INR',
      status: 'captured',
      source,
      metadata: (metadata || {}) as Json,
      verified_at: nowIso,
      updated_at: nowIso,
    },
    { onConflict: 'razorpay_order_id' }
  );

  if (upsertError && !isMissingRelationOrColumnError(upsertError)) {
    return { success: false, error: 'Failed to record verified payment in ledger.' };
  }

  const profileResult = await applyProfilePlanTier({
    userId,
    plan,
    subscriptionStatus: 'active',
    periodEnd: calculateSubscriptionPeriodEnd(),
  });

  if (!profileResult.success) {
    return profileResult;
  }

  securityLogger.info('SUBSCRIPTION_TIER_UPDATED', {
    userId,
    plan,
    paymentId,
    orderId,
    source,
  });

  revalidateSubscriptionPaths();
  return { success: true };
}

export async function markPaymentFailedInLedger(orderId: string, paymentId?: string, reason?: string) {
  const admin = getSupabaseAdmin();
  if (!admin || !orderId) return;

  const { error } = await admin
    .from('subscription_payments')
    .update({
      status: 'failed',
      razorpay_payment_id: paymentId || null,
      metadata: reason ? ({ failureReason: reason } as Json) : ({} as Json),
      updated_at: new Date().toISOString(),
    })
    .eq('razorpay_order_id', orderId)
    .eq('status', 'created');

  if (error && !isMissingRelationOrColumnError(error)) {
    console.warn('[markPaymentFailedInLedger] Warning:', error.message);
  }
}

export async function handleRefundedSubscriptionPayment(paymentId: string) {
  const admin = getSupabaseAdmin();
  if (!admin || !paymentId) return;

  const { data: paymentRow, error: fetchError } = await admin
    .from('subscription_payments')
    .select('id, user_id, status, created_at')
    .eq('razorpay_payment_id', paymentId)
    .maybeSingle();

  if (fetchError && !isMissingRelationOrColumnError(fetchError)) {
    console.warn('[handleRefundedSubscriptionPayment] Lookup error:', fetchError.message);
    return;
  }

  if (!paymentRow) return;

  await admin
    .from('subscription_payments')
    .update({
      status: 'refunded',
      updated_at: new Date().toISOString(),
    })
    .eq('id', paymentRow.id);

  // Only downgrade if the user has no newer active captured payment
  const { data: newerActive } = await admin
    .from('subscription_payments')
    .select('id')
    .eq('user_id', paymentRow.user_id)
    .eq('status', 'captured')
    .gt('created_at', paymentRow.created_at)
    .limit(1)
    .maybeSingle();

  if (!newerActive) {
    await applyProfilePlanTier({
      userId: paymentRow.user_id,
      plan: 'free',
      subscriptionStatus: 'refunded',
      periodEnd: null,
    });
  }

  securityLogger.audit('SUBSCRIPTION_PAYMENT_REFUNDED', {
    userId: paymentRow.user_id,
    paymentId,
  });

  revalidateSubscriptionPaths();
}
