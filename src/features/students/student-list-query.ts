import { studentListQuerySchema, type StudentListQuery } from "./schemas";

export type StudentSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function normalizeStudentListQuery(raw: StudentSearchParams) {
  return studentListQuerySchema.parse({
    q: firstValue(raw.q),
    status: firstValue(raw.status),
    gender: firstValue(raw.gender),
    classIds: raw.classId,
    academicYearId: firstValue(raw.academicYearId),
    page: firstValue(raw.page),
    sort: firstValue(raw.sort),
    direction: firstValue(raw.direction),
  });
}

export function studentListHref(
  query: StudentListQuery,
  options: {
    page?: number;
    includeDefaults?: boolean;
    pathname?:
      "/students" | "/students/print" | "/admissions" | "/api/students/export";
  } = {},
) {
  const params = new URLSearchParams();
  const includeDefaults = options.includeDefaults ?? false;
  if (query.q) params.set("q", query.q);
  if (includeDefaults || query.status !== "active")
    params.set("status", query.status);
  if (query.gender !== "all") params.set("gender", query.gender);
  for (const classId of query.classIds)
    params.append("classId", String(classId));
  if (query.academicYearId)
    params.set("academicYearId", String(query.academicYearId));
  if (includeDefaults || query.sort !== "name") params.set("sort", query.sort);
  if (includeDefaults || query.direction !== "asc")
    params.set("direction", query.direction);
  if (options.page && options.page > 1)
    params.set("page", String(options.page));

  const pathname = options.pathname ?? "/students";
  const suffix = params.toString();
  return suffix ? `${pathname}?${suffix}` : pathname;
}

export function studentSortLabel(query: StudentListQuery) {
  if (query.sort === "newest")
    return query.direction === "desc"
      ? "Newest admission first"
      : "Oldest admission first";
  if (query.sort === "admission")
    return query.direction === "desc"
      ? "Admission number descending"
      : "Admission number ascending";
  return query.direction === "desc" ? "Student name Z–A" : "Student name A–Z";
}
