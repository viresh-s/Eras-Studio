import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { securityLogger } from '@/lib/security/logger';
import {
  getPlanAmountPaise,
  isPaidSubscriptionPlan,
  verifyRazorpayWebhookSignature,
} from '@/lib/payments/razorpay';
import {
  fulfillVerifiedSubscriptionPayment,
  handleRefundedSubscriptionPayment,
  markPaymentFailedInLedger,
} from '@/lib/payments/subscriptionFulfillment';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string | null;
        amount?: number;
        currency?: string;
        status?: string;
        error_description?: string | null;
        notes?: Record<string, string>;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        notes?: Record<string, string>;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
      };
    };
  };
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json(
      { error: 'Webhook secret is not configured.' },
      { status: 503 }
    );
  }

  const signature = request.headers.get('x-razorpay-signature') || '';
  const rawBody = await request.text();

  if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    securityLogger.alert('RAZORPAY_WEBHOOK_INVALID_SIGNATURE', {
      ip: request.headers.get('x-forwarded-for') || 'unknown',
    });
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let body: RazorpayWebhookPayload;
  try {
    body = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Malformed webhook payload.' }, { status: 400 });
  }

  const event = body.event || '';
  const paymentEntity = body.payload?.payment?.entity;
  const orderEntity = body.payload?.order?.entity;

  try {
    if (event === 'payment.captured' || event === 'order.paid') {
      const paymentId = paymentEntity?.id;
      const orderId = paymentEntity?.order_id || orderEntity?.id;

      if (!paymentId || !orderId) {
        return NextResponse.json({ received: true, ignored: 'missing_identifiers' });
      }

      const notes = {
        ...(orderEntity?.notes || {}),
        ...(paymentEntity?.notes || {}),
      };

      let userId = notes.userId;
      let rawPlan = notes.targetPlan;

      if (!userId || !rawPlan) {
        const admin = getSupabaseAdmin();
        if (admin) {
          const { data: ledgerOrder } = await admin
            .from('subscription_payments')
            .select('user_id, plan')
            .eq('razorpay_order_id', orderId)
            .maybeSingle();

          if (ledgerOrder) {
            userId = userId || ledgerOrder.user_id;
            rawPlan = rawPlan || ledgerOrder.plan;
          }
        }
      }

      if (!userId || !rawPlan || !isPaidSubscriptionPlan(rawPlan)) {
        securityLogger.warn('RAZORPAY_WEBHOOK_UNRESOLVED_ORDER', {
          event,
          orderId,
          paymentId,
        });
        return NextResponse.json({ received: true, ignored: 'unresolved_order_metadata' });
      }

      const expectedAmount = getPlanAmountPaise(rawPlan);
      const amount = paymentEntity?.amount ?? orderEntity?.amount ?? 0;
      const currency = paymentEntity?.currency ?? orderEntity?.currency ?? 'INR';

      if (amount !== expectedAmount || currency !== 'INR') {
        securityLogger.alert('RAZORPAY_WEBHOOK_AMOUNT_MISMATCH', {
          event,
          orderId,
          paymentId,
          userId,
          plan: rawPlan,
          expectedAmount,
          actualAmount: amount,
          currency,
        });
        return NextResponse.json({ received: true, ignored: 'amount_mismatch' });
      }

      const result = await fulfillVerifiedSubscriptionPayment({
        userId,
        plan: rawPlan,
        orderId,
        paymentId,
        amountPaise: amount,
        source: 'webhook',
        metadata: { event },
      });

      if (!result.success) {
        console.error('[Razorpay Webhook] Fulfillment error:', result.error);
        return NextResponse.json({ error: result.error || 'Fulfillment failed.' }, { status: 500 });
      }
    } else if (event === 'payment.failed') {
      const orderId = paymentEntity?.order_id;
      if (orderId) {
        await markPaymentFailedInLedger(
          orderId,
          paymentEntity?.id,
          paymentEntity?.error_description || undefined
        );
      }
    } else if (event === 'refund.processed' || event === 'payment.refunded') {
      const paymentId = body.payload?.refund?.entity?.payment_id || paymentEntity?.id;
      if (paymentId) {
        await handleRefundedSubscriptionPayment(paymentId);
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[Razorpay Webhook] Unexpected processing error:', err);
    return NextResponse.json({ error: 'Webhook processing error.' }, { status: 500 });
  }
}
