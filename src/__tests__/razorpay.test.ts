import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  SUBSCRIPTION_PLANS,
  buildRazorpayBasicAuth,
  calculateSubscriptionPeriodEnd,
  getPlanAmountPaise,
  isPaidSubscriptionPlan,
  validateOrderAndPaymentMatch,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
  type RazorpayOrderResponse,
  type RazorpayPaymentResponse,
} from "@/lib/payments/razorpay";

function signCheckout(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

function signWebhook(rawBody: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

describe("razorpay payment verification", () => {
  it("enforces immutable INR pricing for subscription plans", () => {
    expect(SUBSCRIPTION_PLANS.free.amountPaise).toBe(0);
    expect(getPlanAmountPaise("lite")).toBe(49900);
    expect(getPlanAmountPaise("pro")).toBe(99900);
    expect(isPaidSubscriptionPlan("lite")).toBe(true);
    expect(isPaidSubscriptionPlan("pro")).toBe(true);
    expect(isPaidSubscriptionPlan("free")).toBe(false);
    expect(isPaidSubscriptionPlan("elite")).toBe(false);
  });

  it("verifies checkout HMAC-SHA256 signatures in constant time and rejects tampering", () => {
    const secret = "rzp_test_secret_123456";
    const orderId = "order_P9x12345";
    const paymentId = "pay_P9x67890";
    const validSig = signCheckout(orderId, paymentId, secret);

    expect(verifyRazorpayCheckoutSignature(orderId, paymentId, validSig, secret)).toBe(true);
    expect(verifyRazorpayCheckoutSignature(orderId, paymentId, validSig.toUpperCase(), secret)).toBe(true);
    expect(verifyRazorpayCheckoutSignature(orderId, "pay_other", validSig, secret)).toBe(false);
    expect(verifyRazorpayCheckoutSignature(orderId, paymentId, "not-valid-hex!", secret)).toBe(false);
    expect(verifyRazorpayCheckoutSignature(orderId, paymentId, "", secret)).toBe(false);
  });

  it("verifies webhook HMAC-SHA256 signatures over exact raw JSON body", () => {
    const secret = "whsec_test_987654";
    const rawBody = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1" } } } });
    const sig = signWebhook(rawBody, secret);

    expect(verifyRazorpayWebhookSignature(rawBody, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${rawBody} `, sig, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(rawBody, "0".repeat(64), secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(rawBody, sig, "")).toBe(false);
  });

  it("validates authoritative order/payment matching and blocks cross-plan or cross-user reuse", () => {
    const userId = "usr_owner_1";
    const order: RazorpayOrderResponse = {
      id: "order_100",
      amount: 99900,
      currency: "INR",
      status: "paid",
      notes: { userId, targetPlan: "pro" },
    };
    const payment: RazorpayPaymentResponse = {
      id: "pay_200",
      order_id: "order_100",
      amount: 99900,
      currency: "INR",
      status: "captured",
    };

    expect(
      validateOrderAndPaymentMatch({
        userId,
        targetPlan: "pro",
        orderId: "order_100",
        order,
        payment,
      }).valid
    ).toBe(true);

    // Block cross-plan escalation (paid ₹499 Lite order submitted as Pro)
    const liteOrder: RazorpayOrderResponse = {
      id: "order_lite",
      amount: 49900,
      currency: "INR",
      status: "paid",
      notes: { userId, targetPlan: "lite" },
    };
    const litePayment: RazorpayPaymentResponse = {
      id: "pay_lite",
      order_id: "order_lite",
      amount: 49900,
      currency: "INR",
      status: "captured",
    };
    expect(
      validateOrderAndPaymentMatch({
        userId,
        targetPlan: "pro",
        orderId: "order_lite",
        order: liteOrder,
        payment: litePayment,
      }).valid
    ).toBe(false);

    // Block cross-user replay
    expect(
      validateOrderAndPaymentMatch({
        userId: "usr_attacker",
        targetPlan: "pro",
        orderId: "order_100",
        order,
        payment,
      }).valid
    ).toBe(false);

    // Block incomplete/failed payments
    expect(
      validateOrderAndPaymentMatch({
        userId,
        targetPlan: "pro",
        orderId: "order_100",
        order,
        payment: { ...payment, status: "failed" },
      }).valid
    ).toBe(false);

    // Block foreign currency mismatch
    expect(
      validateOrderAndPaymentMatch({
        userId,
        targetPlan: "pro",
        orderId: "order_100",
        order,
        payment: { ...payment, currency: "USD" },
      }).valid
    ).toBe(false);
  });

  it("formats basic auth headers and 30-day billing periods accurately", () => {
    expect(buildRazorpayBasicAuth("rzp_test_1", "sec_2")).toBe(
      `Basic ${Buffer.from("rzp_test_1:sec_2").toString("base64")}`
    );
    const start = new Date("2026-01-01T00:00:00.000Z");
    expect(calculateSubscriptionPeriodEnd(start)).toBe("2026-01-31T00:00:00.000Z");
  });
});
