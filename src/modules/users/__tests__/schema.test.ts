import { describe, expect, it } from "vitest";
import { sharedProfileInput } from "../service";

describe("shared profile input (D504)", () => {
  it("accepts the form, clears empty text and refuses bad values", () => {
    expect(
      sharedProfileInput.parse({
        displayName: " Anna ",
        country: "pl",
        city: "",
        timezone: "Europe/Warsaw",
        languages: [{ code: "EN", level: "C1" }],
        about: "",
      }),
    ).toEqual({
      displayName: "Anna",
      country: "PL",
      city: null,
      timezone: "Europe/Warsaw",
      languages: [{ code: "en", level: "C1" }],
      about: null,
    });
    const base = {
      displayName: null,
      country: null,
      city: null,
      timezone: null,
      languages: [],
      about: null,
    };
    expect(
      sharedProfileInput.safeParse({ ...base, country: "Poland" }).success,
    ).toBe(false);
    expect(
      sharedProfileInput.safeParse({ ...base, timezone: "Mars/Olympus" })
        .success,
    ).toBe(false);
    expect(
      sharedProfileInput.safeParse({
        ...base,
        languages: [{ code: "en", level: "fluent" }],
      }).success,
    ).toBe(false);
    expect(
      sharedProfileInput.safeParse({ ...base, email: "a@b.c" }).success,
    ).toBe(false);
  });
});
