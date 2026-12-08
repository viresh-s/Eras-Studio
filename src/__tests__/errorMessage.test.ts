import { describe, expect, it } from "vitest";
import { getReadableClientError } from "@/lib/utils/errorMessage";

describe("getReadableClientError", () => {
  it("hides minified React #441 errors and RSC stripped server component errors behind the fallback", () => {
    expect(
      getReadableClientError(
        new Error(
          "Minified React error #441; visit https://react.dev/errors/441 for the full message"
        )
      )
    ).toBe("Something went wrong. Please try again.");

    expect(
      getReadableClientError(
        "An error occurred in the Server Components render.",
        "Unable to load profile."
      )
    ).toBe("Unable to load profile.");
  });

  it("maps stale Next.js Server Action mismatch errors to a refresh prompt", () => {
    expect(
      getReadableClientError(new Error("Failed to find Server Action 'abc123'."))
    ).toBe("A newer version of Eras Studio is available. Please refresh the page and try again.");

    expect(
      getReadableClientError("Server Action xyz was not found on the server.")
    ).toBe("A newer version of Eras Studio is available. Please refresh the page and try again.");
  });

  it("maps payload limit and transient network errors to friendly messages", () => {
    expect(getReadableClientError(new Error("Body exceeded 1 MB limit"))).toBe(
      "The uploaded payload was too large. Please try smaller files or fewer items."
    );
    expect(getReadableClientError("HTTP 413 Payload Too Large")).toBe(
      "The uploaded payload was too large. Please try smaller files or fewer items."
    );
    expect(getReadableClientError(new Error("Failed to fetch"))).toBe(
      "Network connection interrupted. Please check your internet connection and try again."
    );
    expect(getReadableClientError(new Error("NetworkError when attempting to fetch resource."))).toBe(
      "Network connection interrupted. Please check your internet connection and try again."
    );
  });

  it("returns clean custom messages or fallback for empty/unknown inputs", () => {
    expect(getReadableClientError(new Error("Please sign in first."))).toBe("Please sign in first.");
    expect(getReadableClientError("   ", "Custom fallback")).toBe("Custom fallback");
    expect(getReadableClientError(null, "Custom fallback")).toBe("Custom fallback");
  });
});
