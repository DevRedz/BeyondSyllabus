import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";
import scraper from "../scripts/scrape-columbia-bulletin.js";

const { parseCourseBlock, parseCourseTitle, parseTerm, splitProfessorNames } = scraper;

describe("parseCourseTitle", () => {
  it.each([
    ["COMS W4111 INTRODUCTION TO DATABASES.", "COMS W4111", "INTRODUCTION TO DATABASES"],
    ["ANTH UN1002 The Interpretation of Culture", "ANTH UN1002", "The Interpretation of Culture"],
    ["COMS\u00a0W4111   Databases", "COMS W4111", "Databases"],
  ])("reads the code and title from %j", (text, courseCode, title) => {
    expect(parseCourseTitle(text)).toEqual({ courseCode, title });
  });

  it.each(["", "Introduction to Databases", "COMS W4111"])("rejects %j", (text) => {
    expect(parseCourseTitle(text)).toBeNull();
  });
});

describe("parseTerm", () => {
  it("normalizes the season", () => {
    expect(parseTerm("SPRING 2026: COMS W4111")).toEqual({ semester: "Spring", year: 2026 });
  });
  it("returns null when there is no term", () => {
    expect(parseTerm("Section/Call Number")).toBeNull();
  });
});

describe("splitProfessorNames", () => {
  it("splits co-instructors", () => {
    expect(splitProfessorNames("Ada Lovelace, Alan Turing and Grace Hopper")).toEqual([
      "Ada Lovelace", "Alan Turing", "Grace Hopper",
    ]);
  });
  it("does not split a name that contains 'and'", () => {
    expect(splitProfessorNames("Alexandra Sandoval")).toEqual(["Alexandra Sandoval"]);
  });
  it.each(["", "TBA", "Staff", "To be announced"])("ignores the placeholder %j", (text) => {
    expect(splitProfessorNames(text)).toEqual([]);
  });
});

describe("parseCourseBlock", () => {
  const department = { code: "ENG_COMPUTER_SCIENCE" };
  const parse = (html: string) => {
    const $ = cheerio.load(html);
    return parseCourseBlock($, $(".courseblock"), department, "https://example.com", "2026-2027");
  };

  it("reads the course and one offering per section", () => {
    const { course, offerings } = parse(`
      <div class="courseblock">
        <p class="courseblocktitle"><strong>COMS W4111 Databases.</strong> <em>3.00 points.</em></p>
        <p class="courseblockdesc">Relational model and SQL.</p>
        <p>Prerequisites: COMS W3134</p>
        <table class="scheduletbl">
          <tr><td class="unifyTerm">Spring 2026: COMS W4111</td></tr>
          <tr><th>Course Number</th><th>Section/Call Number</th><th>Times/Location</th><th>Instructor</th></tr>
          <tr><td>COMS 4111</td><td>001/12345</td><td>F 10:10am<br/>417 Mudd</td><td>Ada Lovelace</td></tr>
          <tr><td>COMS 4111</td><td>002/12346</td><td></td><td></td></tr>
        </table>
      </div>`);

    expect(course).toMatchObject({
      courseCode: "COMS W4111",
      title: "Databases",
      credits: 3,
      description: "Relational model and SQL.",
      prerequisites: "COMS W3134",
      academicYear: "2026-2027",
    });
    expect(offerings).toHaveLength(2);
    expect(offerings[0]).toMatchObject({
      semester: "Spring", year: 2026, section: "001", call_number: "12345",
      schedule: "F 10:10am", location: "417 Mudd", professor: "Ada Lovelace",
    });
    expect(offerings[1]).toMatchObject({ section: "002", schedule: null, professor: null });
  });

  it("keeps a course that has no schedule", () => {
    const { course, offerings } = parse(
      `<div class="courseblock"><p class="courseblocktitle"><strong>COMS W4111 Databases</strong></p></div>`,
    );
    expect(course).toMatchObject({ credits: null, description: null, prerequisites: null });
    expect(offerings).toEqual([]);
  });

  it("skips a block without a course code", () => {
    const html = `<div class="courseblock"><p class="courseblocktitle"><strong>Overview</strong></p></div>`;
    expect(parse(html)).toEqual({ course: null, offerings: [] });
  });
});
