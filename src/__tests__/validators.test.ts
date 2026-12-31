import { describe, expect, it } from "vitest";
import {
  filterSafeArtworkUpdates,
  filterSafeUserUpdates,
  isValidCorApplicationStatus,
  isValidCorMemberStatus,
  isValidCorOpportunityStatus,
  isValidCorOpportunityWorkplace,
  isValidCorRequestStatus,
  isValidId,
  isValidReportReason,
  isValidReportStateTransition,
  sanitizeClientError,
  sanitizeText,
  sanitizeUrl,
  validatePlatformSettings,
} from "@/lib/security/validators";

describe("security validators", () => {
  it("strips HTML tags and enforces maxLength in sanitizeText", () => {
    expect(sanitizeText("  <script>alert(1)</script>Hello <b>World</b>  ")).toBe(
      "alert(1)Hello World"
    );
    expect(sanitizeText("abcdef", 4)).toBe("abcd");
    expect(sanitizeText(12345)).toBe("");
  });

  it("allows only http/https URLs in sanitizeUrl", () => {
    expect(sanitizeUrl("https://eras.studio/artwork/1")).toBe("https://eras.studio/artwork/1");
    expect(sanitizeUrl("eras.studio/gallery")).toBe("https://eras.studio/gallery");
    expect(sanitizeUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeUrl("")).toBeNull();
  });

  it("validates UUID and prefixed application IDs in isValidId", () => {
    expect(isValidId("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidId("art_01abcXYZ")).toBe(true);
    expect(isValidId("usr_123-456_789")).toBe(true);
    expect(isValidId("../etc/passwd")).toBe(false);
    expect(isValidId("invalid-id")).toBe(false);
    expect(isValidId(null)).toBe(false);
  });

  it("prevents mass-assignment escalation on user and artwork updates", () => {
    const filteredUser = filterSafeUserUpdates(
      {
        name: "  Aria Vance ",
        status: "active",
        plan: "pro",
        role: "admin",
        id: "tampered",
      },
      { allowRoleChange: true }
    );
    expect(filteredUser).toEqual({ name: "Aria Vance", status: "active", plan: "pro" });

    const roleUpdated = filterSafeUserUpdates(
      { role: "creator", plan: "lite" },
      { allowRoleChange: true }
    );
    expect(roleUpdated).toEqual({ role: "creator", plan: "lite" });

    const filteredArtwork = filterSafeArtworkUpdates({
      medium: " Oil on Linen ",
      imageUrl: "javascript:alert(1)",
      isFeatured: true,
      creatorId: "hijack",
    });
    expect(filteredArtwork).toEqual({ medium: "Oil on Linen", isFeatured: true });
  });

  it("masks SQL/driver internal errors in sanitizeClientError while keeping safe messages", () => {
    expect(sanitizeClientError(new Error("Invalid input provided"))).toBe("Invalid input provided");
    expect(
      sanitizeClientError(
        new Error('null value in column "email" violates postgres constraint'),
        "Safe fallback"
      )
    ).toBe("Safe fallback");
    expect(sanitizeClientError(new Error("SELECT * FROM users"), "Safe fallback")).toBe(
      "Safe fallback"
    );
  });

  it("validates platform settings bounds and sanitizes announcements", () => {
    const validResult = validatePlatformSettings({
      freeArtworkLimit: 10,
      corEnabled: true,
      platformAnnouncement: "  <b>Welcome</b> to ERAS  ",
      defaultProfileVisibility: "public",
    });
    expect(validResult.valid).toBe(true);
    expect(validResult.sanitized).toEqual({
      freeArtworkLimit: 10,
      corEnabled: true,
      platformAnnouncement: "Welcome to ERAS",
      defaultProfileVisibility: "public",
    });

    const invalidResult = validatePlatformSettings({
      freeArtworkLimit: -1,
      inviteRequestLimit: 99999,
      defaultProfileVisibility: "hidden",
    });
    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.errors?.freeArtworkLimit).toBeDefined();
    expect(invalidResult.errors?.inviteRequestLimit).toBeDefined();
    expect(invalidResult.errors?.defaultProfileVisibility).toBeDefined();
  });

  it("enforces report and COR status allowlists", () => {
    expect(isValidReportReason("Spam or scam")).toBe(true);
    expect(isValidReportReason("Arbitrary reason")).toBe(false);
    expect(isValidReportStateTransition("pending", "resolved").valid).toBe(true);
    expect(isValidReportStateTransition("pending", "archived" as never).valid).toBe(false);

    expect(isValidCorRequestStatus("approved")).toBe(true);
    expect(isValidCorMemberStatus("active")).toBe(true);
    expect(isValidCorOpportunityStatus("open")).toBe(true);
    expect(isValidCorOpportunityWorkplace("Remote")).toBe(true);
    expect(isValidCorApplicationStatus("Interview")).toBe(true);
    expect(isValidCorApplicationStatus("Hacked")).toBe(false);
  });
});
