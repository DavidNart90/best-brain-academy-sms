import { describe, expect, it } from "vitest";
import {
  normalizeStudentListQuery,
  studentListHref,
  studentSortLabel,
} from "./student-list-query";

describe("student list query", () => {
  it("normalizes repeated class filters without duplicates or invalid ids", () => {
    expect(
      normalizeStudentListQuery({
        classId: ["7", "3", "7", "0", "not-an-id"],
        sort: "newest",
        direction: "desc",
      }),
    ).toMatchObject({
      classIds: [7, 3],
      sort: "newest",
      direction: "desc",
      page: 1,
    });
  });

  it("keeps every selected class and the exact sort in table and print links", () => {
    const query = normalizeStudentListQuery({
      q: "Ama",
      classId: ["2", "5"],
      status: "all",
      gender: "female",
      academicYearId: "4",
      sort: "name",
      direction: "desc",
    });

    const printUrl = new URL(
      studentListHref(query, { pathname: "/students/print" }),
      "https://school.example",
    );
    expect(printUrl.pathname).toBe("/students/print");
    expect(printUrl.searchParams.getAll("classId")).toEqual(["2", "5"]);
    expect(printUrl.searchParams.get("direction")).toBe("desc");
    expect(printUrl.searchParams.get("page")).toBeNull();
    expect(studentSortLabel(query)).toBe("Student name Z–A");
  });

  it("resets malformed URL values to bounded defaults", () => {
    expect(
      normalizeStudentListQuery({
        q: "x".repeat(100),
        page: "-3",
        status: "unknown",
        sort: "unknown",
        direction: "sideways",
      }),
    ).toMatchObject({
      q: "",
      classIds: [],
      page: 1,
      status: "active",
      sort: "name",
      direction: "asc",
    });
  });
});
