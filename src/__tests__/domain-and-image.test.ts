import { describe, expect, it } from "vitest";
import {
  LUGGAGE_SIZE_LABELS,
  STATUS_LABELS,
  formatPriceEur,
  sanitizeHttpUrl,
} from "@/types/wardrobe";
import { isAcceptedImageFile } from "@/lib/image/process";

describe("domain helpers & image validation", () => {
  it("formats EUR prices properly and rejects invalid/negative values", () => {
    expect(formatPriceEur(undefined)).toBeNull();
    expect(formatPriceEur(NaN)).toBeNull();
    expect(formatPriceEur(-5)).toBeNull();

    const intFormatted = formatPriceEur(50);
    expect(intFormatted).toContain("50");
    expect(intFormatted).toContain("€");

    const decFormatted = formatPriceEur(49.95);
    expect(decFormatted).toContain("49,95");
    expect(decFormatted).toContain("€");
  });

  it("sanitizes purchase URLs and rejects unsafe schemes", () => {
    expect(sanitizeHttpUrl(undefined)).toBeUndefined();
    expect(sanitizeHttpUrl("   ")).toBeUndefined();
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeUndefined();
    expect(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeUndefined();
    expect(sanitizeHttpUrl("not-a-url")).toBeUndefined();

    expect(sanitizeHttpUrl("  https://example.com/item?id=1  ")).toBe(
      "https://example.com/item?id=1"
    );
    expect(sanitizeHttpUrl("http://shop.test/coat")).toBe(
      "http://shop.test/coat"
    );
  });

  it("accepts standard image MIME types and Android camera files with empty MIME", () => {
    expect(
      isAcceptedImageFile(new File(["a"], "photo.jpg", { type: "image/jpeg" }))
    ).toBe(true);
    expect(
      isAcceptedImageFile(new File(["a"], "photo.png", { type: "image/png" }))
    ).toBe(true);
    expect(
      isAcceptedImageFile(new File(["a"], "IMG_20261225.heic", { type: "" }))
    ).toBe(true);
    expect(
      isAcceptedImageFile(new File(["a"], "capture.webp", { type: "" }))
    ).toBe(true);
    expect(
      isAcceptedImageFile(new File(["a"], "notes.pdf", { type: "application/pdf" }))
    ).toBe(false);
    expect(
      isAcceptedImageFile(new File(["a"], "readme.txt", { type: "" }))
    ).toBe(false);
  });

  it("exposes wishlist status label and luggage size labels", () => {
    expect(STATUS_LABELS.wishlist).toBe("Lista de deseos");
    expect(STATUS_LABELS.active).toBe("Disponible");
    expect(STATUS_LABELS.laundry).toBe("En lavandería");
    expect(LUGGAGE_SIZE_LABELS.backpack).toBeTruthy();
    expect(LUGGAGE_SIZE_LABELS.cabin).toBeTruthy();
    expect(LUGGAGE_SIZE_LABELS.checked).toBeTruthy();
  });
});
