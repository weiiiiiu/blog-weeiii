import { dateToYMDHM, getDateParts, isValidDate, parseDate } from "../lib/date";

describe("date parsing and deterministic prerendering", () => {
  test.each([
    ["2026-07-28", "2026-07-27T16:00:00.000Z"],
    ["2026-01-06 03:04", "2026-01-05T19:04:00.000Z"],
    // The live-site bug: frontmatter time is Shanghai wall time, not UTC.
    ["2026-09-08 23:06:00", "2026-09-08T15:06:00.000Z"],
    ["2026-09-08T23:06:00", "2026-09-08T15:06:00.000Z"],
    ["2026-09-09T01:00:00+08:00", "2026-09-08T17:00:00.000Z"],
    ["2026-07-28T00:00:00.000Z", "2026-07-28T00:00:00.000Z"],
    ["2026-07-28T00:00:00-0700", "2026-07-28T07:00:00.000Z"],
  ])("parses %s independently of the machine time zone", (input, expected) => {
    expect(parseDate(input).toISOString()).toBe(expected);
  });

  test("honours DST of an explicit zone on both sides of the switch", () => {
    // America/Los_Angeles: PST (-8) in January, PDT (-7) in July.
    expect(parseDate("2026-01-15 12:00", "America/Los_Angeles").toISOString()).toBe(
      "2026-01-15T20:00:00.000Z",
    );
    expect(parseDate("2026-07-15 12:00", "America/Los_Angeles").toISOString()).toBe(
      "2026-07-15T19:00:00.000Z",
    );
    // Half-hour and day-crossing offsets.
    expect(parseDate("2026-03-01 00:00", "Asia/Kolkata").toISOString()).toBe(
      "2026-02-28T18:30:00.000Z",
    );
    expect(parseDate("2026-03-01 00:00", "Pacific/Kiritimati").toISOString()).toBe(
      "2026-02-28T10:00:00.000Z",
    );
  });

  test.each(["", "not a date", "2026-13-01", "2026-01-01 25:00", "今天的想法"])(
    "rejects %j",
    (input) => {
      const error = console.error;
      console.error = () => {}; // parseDate logs the bad input
      try {
        expect(isValidDate(parseDate(input))).toBe(false);
      } finally {
        console.error = error;
      }
    },
  );

  test("uses the site calendar date for the prerendered snapshot", () => {
    const date = new Date("2026-09-08T17:00:00.000Z");
    expect(dateToYMDHM(date, "Asia/Shanghai")).toBe("2026-09-09 01:00");
    expect(dateToYMDHM(date, "America/Los_Angeles")).toBe("2026-09-08 10:00");
    expect(dateToYMDHM(date, "UTC")).toBe("2026-09-08 17:00");
  });

  test("formats midnight with hour zero and preserves day boundaries", () => {
    expect(
      getDateParts(parseDate("2026-07-28"), "Asia/Shanghai"),
    ).toMatchObject({
      year: "2026",
      month: "07",
      day: "28",
      hour: "00",
      minute: "00",
    });
  });
});
