import { User } from '../types';
import { getSupabaseAdmin } from '../supabase/server';
import { usersRepo } from './users';

export interface SubscriptionStats {
  freeCount: number;
  liteCount: number;
  proCount: number;
  totalAmountGenerated: number;
  monthlyRecurringRevenue: number;
  eliteCount: number;
  totalPaidSubscribers: number;
  conversionRate: number;
  proPercentage: number;
  elitePercentage: number;
  verifiedPaymentsCount: number;
}

export type Subscriber = User;

export async function getSubscriptionStats(): Promise<SubscriptionStats> {
  const users = await usersRepo.list();

  const proCount = users.filter((u) => u.plan === "pro").length;
  const eliteCount = users.filter((u) => u.plan === "elite").length;
  const liteCount = users.filter((u) => u.plan === "lite").length;
  const freeCount = users.filter((u) => !u.plan || u.plan === "free").length;

  const totalPaidSubscribers = proCount + liteCount + eliteCount;
  const totalUsers = totalPaidSubscribers + freeCount;

  // Monthly Recurring Revenue in INR: Lite (₹499/mo) + Pro/Elite (₹999/mo)
  const monthlyRecurringRevenue = liteCount * 499 + (proCount + eliteCount) * 999;

  let verifiedRevenueInr = 0;
  let verifiedPaymentsCount = 0;

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data: capturedPayments, error } = await admin
        .from('subscription_payments')
        .select('amount_paise')
        .eq('status', 'captured');

      if (!error && Array.isArray(capturedPayments)) {
        verifiedPaymentsCount = capturedPayments.length;
        verifiedRevenueInr = Math.round(
          capturedPayments.reduce((sum, row) => sum + (row.amount_paise || 0), 0) / 100
        );
      }
    } catch {
      // Fallback cleanly if subscription_payments table is not yet migrated
    }
  }

  // Fallback to estimated INR lifetime revenue if no verified ledger rows exist yet
  let totalAmountGenerated = verifiedRevenueInr;
  if (verifiedPaymentsCount === 0 && totalPaidSubscribers > 0) {
    const now = Date.now();
    let estimatedLifetimeInr = 0;
    users.forEach((u) => {
      if (u.plan === "lite" || u.plan === "pro" || u.plan === "elite") {
        const signupTime = new Date(u.createdAt).getTime();
        const monthsActive = isNaN(signupTime)
          ? 1
          : Math.max(1, Math.min(24, Math.floor((now - signupTime) / (1000 * 60 * 60 * 24 * 30.5))));
        const monthlyRate = u.plan === "lite" ? 499 : 999;
        estimatedLifetimeInr += monthsActive * monthlyRate;
      }
    });
    totalAmountGenerated = estimatedLifetimeInr;
  }

  const conversionRate = totalUsers > 0 ? Math.round((totalPaidSubscribers / totalUsers) * 100) : 0;
  const proPercentage =
    totalPaidSubscribers > 0 ? Math.round((proCount / totalPaidSubscribers) * 100) : 0;
  const elitePercentage =
    totalPaidSubscribers > 0 ? Math.round((eliteCount / totalPaidSubscribers) * 100) : 0;

  return {
    freeCount,
    liteCount,
    proCount,
    totalAmountGenerated,
    monthlyRecurringRevenue,
    eliteCount,
    totalPaidSubscribers,
    conversionRate,
    proPercentage,
    elitePercentage,
    verifiedPaymentsCount,
  };
}

export async function getSubscribers(): Promise<Subscriber[]> {
  return usersRepo.list();
}
