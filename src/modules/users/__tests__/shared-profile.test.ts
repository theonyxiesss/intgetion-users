import { describe, expect, it } from "vitest";
import {
  EMPTY_PROFILE,
  mergeSharedFacts,
  type SharedProfile,
} from "../service";

const anna: SharedProfile = {
  displayName: "Anna Kowalska",
  country: "PL",
  city: "Warsaw",
  timezone: "Europe/Warsaw",
  languages: [
    { code: "pl", level: "native" },
    { code: "en", level: "C1" },
  ],
  about: null,
};

describe("shared profile (D503)", () => {
  it("starts a profile from the first role form", () => {
    expect(
      mergeSharedFacts(
        null,
        {
          displayName: "  Anna Kowalska ",
          country: "pl",
          city: "Warsaw",
          timezone: "Europe/Warsaw",
          languages: [
            { code: "PL", level: "native" },
            { code: "en", level: "C1" },
            { code: "en", level: "B2" },
          ],
        },
        "replace",
      ),
    ).toEqual(anna);
  });

  it("lets the candidate and employer forms overwrite the name and place", () => {
    expect(
      mergeSharedFacts(
        anna,
        { displayName: "Anna Nowak", city: "Kraków" },
        "replace",
      ),
    ).toEqual({ ...anna, displayName: "Anna Nowak", city: "Kraków" });
  });

  it("lets a creator nickname only fill what is empty, and adds new languages", () => {
    expect(
      mergeSharedFacts(
        anna,
        {
          displayName: "glowwithanna",
          country: "DE",
          languages: [{ code: "pl" }, { code: "de" }],
        },
        "fill",
      ),
    ).toEqual({
      ...anna,
      languages: [...anna.languages, { code: "de", level: null }],
    });
    expect(
      mergeSharedFacts(null, { displayName: "glowwithanna" }, "fill"),
    ).toEqual({ ...EMPTY_PROFILE, displayName: "glowwithanna" });
  });

  it("never clears a field and drops invalid values", () => {
    expect(
      mergeSharedFacts(
        anna,
        {
          displayName: "  ",
          country: "Poland",
          city: null,
          timezone: "Mars/Olympus",
          languages: [{ code: "english", level: "C1" }],
        },
        "replace",
      ),
    ).toBeNull();
  });

  it("reports no change when nothing new was said", () => {
    expect(mergeSharedFacts(anna, { country: "PL" }, "replace")).toBeNull();
    expect(mergeSharedFacts(null, {}, "replace")).toBeNull();
  });

  it("keeps an unknown language level out", () => {
    expect(
      mergeSharedFacts(
        null,
        { languages: [{ code: "en", level: "fluent" }] },
        "replace",
      )?.languages,
    ).toEqual([{ code: "en", level: null }]);
  });

});

describe("a role form adds languages and never removes them (D507, D508)", () => {
  it("keeps known levels and the languages it does not name", () => {
    expect(
      mergeSharedFacts(
        anna,
        { languages: [{ code: "en" }, { code: "de" }] },
        "replace",
      )?.languages,
    ).toEqual([
      { code: "pl", level: "native" },
      { code: "en", level: "C1" },
      { code: "de", level: null },
    ]);
  });

  it("updates the level of a language the form names", () => {
    expect(
      mergeSharedFacts(
        anna,
        { languages: [{ code: "en", level: "C2" }] },
        "replace",
      )?.languages,
    ).toEqual([
      { code: "pl", level: "native" },
      { code: "en", level: "C2" },
    ]);
  });
});
