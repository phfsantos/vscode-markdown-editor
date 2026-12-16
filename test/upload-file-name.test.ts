import { describe, expect, test } from "vitest";
import { uploadFileName } from "../packages/media/src/upload-file-name";

describe("uploadFileName", () => {
  const now = new Date(2026, 11, 16, 9, 5, 7);

  test("prefixes the local timestamp as yyyyMMdd_HHmmss", () => {
    expect(uploadFileName("photo.png", now)).toBe("20261216_090507_photo.png");
  });

  test("replaces only the first run of unsafe characters (existing behaviour)", () => {
    expect(uploadFileName("my photo (1).png", now)).toBe("20261216_090507_my_photo (1).png");
  });
});
