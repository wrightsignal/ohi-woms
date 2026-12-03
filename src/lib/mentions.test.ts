import { describe, expect, it } from "vitest";
import { findMentions, mentionQueryAt, splitMentions } from "./mentions";

const people = [
  { id: "bruce", name: "Bruce Tech" },
  { id: "zach", name: "Zach Bourgraf" },
  { id: "bruce2", name: "Bruce" },
];

describe("findMentions", () => {
  it("finds tagged people, case-insensitively", () => {
    expect(findMentions("@bruce tech panel is blocked, cc @Zach Bourgraf", people)).toEqual(["bruce", "zach", "bruce2"]);
  });
  it("needs a word boundary after the name", () => {
    expect(findMentions("@Bruce Techs went home", people)).toEqual(["bruce2"]);
    expect(findMentions("@Brucey", people)).toEqual([]);
  });
  it("ignores plain names and emails", () => {
    expect(findMentions("Bruce Tech said hi; mail bruce@ohi.test", people)).toEqual([]);
  });
});

describe("splitMentions", () => {
  it("highlights the longest matching name", () => {
    expect(splitMentions("@Bruce Tech panel is blocked", ["Bruce", "Bruce Tech"])).toEqual([
      { text: "@Bruce Tech", mention: true },
      { text: " panel is blocked", mention: false },
    ]);
  });
  it("returns plain text when nobody is tagged", () => {
    expect(splitMentions("All good", ["Bruce"])).toEqual([{ text: "All good", mention: false }]);
  });
});

describe("mentionQueryAt", () => {
  it("detects an @ being typed", () => {
    expect(mentionQueryAt("Ask @Bru", 8)).toEqual({ query: "Bru", start: 4 });
    expect(mentionQueryAt("@", 1)).toEqual({ query: "", start: 0 });
    expect(mentionQueryAt("Ask @Bruce T", 12)).toEqual({ query: "Bruce T", start: 4 });
  });
  it("ignores email addresses and finished text", () => {
    expect(mentionQueryAt("mail bruce@ohi", 14)).toBeNull();
    expect(mentionQueryAt("Ask @Bruce Tech now", 19)).toBeNull();
  });
});
