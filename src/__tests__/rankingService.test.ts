import { describe, expect, it } from "vitest";
import {
  calculateCreatorScore,
  getFallbackSeedCreators,
  type CreatorScoringFactors,
} from "@/lib/services/rankingService";

function makeFactors(overrides: Partial<CreatorScoringFactors> = {}): CreatorScoringFactors {
  return {
    inquiryCount: 0,
    recentInquiryCount: 0,
    saveCount: 0,
    publishedArtworkCount: 0,
    soldArtworkCount: 0,
    isPremium: false,
    plan: "free",
    hasProfilePic: false,
    hasBio: false,
    hasDiscipline: false,
    hasAwardsOrStatement: false,
    ...overrides,
  };
}

describe("rankingService", () => {
  it("computes creator scores accurately and enforces category and total 100-pt caps", () => {
    expect(calculateCreatorScore(makeFactors())).toBe(0);

    // Individual weights before hitting caps:
    // inquiries: 1*7 + 1*3.5 = 10.5; saves: 2*5 = 10; craft: 2*4 + 1*4 = 12; tier: 10; completeness: 3+3+2+2 = 10 -> 52.5 -> 53
    expect(
      calculateCreatorScore(
        makeFactors({
          inquiryCount: 1,
          recentInquiryCount: 1,
          saveCount: 2,
          publishedArtworkCount: 2,
          soldArtworkCount: 1,
          plan: "pro",
          hasProfilePic: true,
          hasBio: true,
          hasDiscipline: true,
          hasAwardsOrStatement: true,
        })
      )
    ).toBe(53);

    // Over-saturated values stay strictly capped at 100
    expect(
      calculateCreatorScore(
        makeFactors({
          inquiryCount: 500,
          recentInquiryCount: 200,
          saveCount: 999,
          publishedArtworkCount: 100,
          soldArtworkCount: 50,
          isPremium: true,
          plan: "elite",
          hasProfilePic: true,
          hasBio: true,
          hasDiscipline: true,
          hasAwardsOrStatement: true,
        })
      )
    ).toBe(100);
  });

  it("caps individual scoring pillars independently", () => {
    // Only inquiry signals flooded -> capped at 35 (28 base + 7 recent)
    expect(
      calculateCreatorScore(makeFactors({ inquiryCount: 99, recentInquiryCount: 99 }))
    ).toBe(35);

    // Only save signals flooded -> capped at 25
    expect(calculateCreatorScore(makeFactors({ saveCount: 99 }))).toBe(25);

    // Only portfolio + sales flooded -> capped at 20 (12 portfolio + 8 sold)
    expect(
      calculateCreatorScore(makeFactors({ publishedArtworkCount: 99, soldArtworkCount: 99 }))
    ).toBe(20);
  });

  it("returns ranked fallback showcase creators bounded by limit", () => {
    const topThree = getFallbackSeedCreators(3);
    expect(topThree).toHaveLength(3);
    expect(topThree.map((c) => c.rank)).toEqual([1, 2, 3]);
    expect(topThree[0].score).toBeGreaterThanOrEqual(topThree[1].score);
    expect(topThree[1].score).toBeGreaterThanOrEqual(topThree[2].score);

    expect(getFallbackSeedCreators(0)).toEqual([]);
    expect(getFallbackSeedCreators(50)).toHaveLength(10);
  });
});
