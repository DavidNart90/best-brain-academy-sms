"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { StudentListQuery } from "../schemas";
import type { StudentReferenceData } from "../types";

export function StudentFilters({
  initial,
  reference,
  multipleClasses = false,
}: {
  initial: StudentListQuery;
  reference: StudentReferenceData;
  multipleClasses?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState(initial.q);
  const [status, setStatus] = useState(initial.status);
  const [gender, setGender] = useState(initial.gender);
  const [classIds, setClassIds] = useState(initial.classIds);
  const [yearId, setYearId] = useState(
    initial.academicYearId ? String(initial.academicYearId) : "all",
  );
  const [sortOption, setSortOption] = useState(
    `${initial.sort}:${initial.direction}`,
  );

  useEffect(() => {
    const params = new URLSearchParams();
    const next = query.trim();
    if (next) params.set("q", next);
    else params.delete("q");
    if (status !== "active") params.set("status", status);
    else params.delete("status");
    if (gender !== "all") params.set("gender", gender);
    else params.delete("gender");
    for (const classId of classIds) params.append("classId", String(classId));
    if (yearId !== "all") params.set("academicYearId", yearId);
    else params.delete("academicYearId");
    const [sort = "name", direction = "asc"] = sortOption.split(":");
    if (sort !== "name") params.set("sort", sort);
    if (direction !== "asc") params.set("direction", direction);
    params.delete("page");
    params.delete("notice");
    const nextHref = params.size ? `${pathname}?${params}` : pathname;
    const currentHref = `${window.location.pathname}${window.location.search}`;
    if (nextHref === currentHref) return;
    const timeout = window.setTimeout(() => router.replace(nextHref), 350);
    return () => window.clearTimeout(timeout);
  }, [classIds, gender, pathname, query, router, sortOption, status, yearId]);

  const hasFilters =
    query ||
    status !== "active" ||
    gender !== "all" ||
    classIds.length > 0 ||
    yearId !== "all" ||
    sortOption !== "name:asc";
  return (
    <div className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_repeat(5,minmax(8rem,auto))]">
      <div className="field sm:col-span-2 lg:col-span-1">
        <label htmlFor="student-search" className="field-label">
          Student, admission number or phone
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="student-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
            placeholder="Search students"
          />
        </div>
      </div>
      <FilterSelect
        id="student-status-filter"
        label="Status"
        value={status}
        onChange={setStatus}
        options={[
          { value: "active", label: "Active" },
          { value: "all", label: "All statuses" },
          { value: "inactive", label: "Inactive" },
          { value: "graduated", label: "Graduated" },
          { value: "withdrawn", label: "Withdrawn" },
        ]}
      />
      <FilterSelect
        id="student-gender-filter"
        label="Gender"
        value={gender}
        onChange={setGender}
        options={[
          { value: "all", label: "All genders" },
          { value: "female", label: "Female" },
          { value: "male", label: "Male" },
        ]}
      />
      {multipleClasses ? (
        <ClassMultiSelect
          classes={reference.classes}
          selectedIds={classIds}
          onChange={setClassIds}
        />
      ) : (
        <FilterSelect
          id="student-class-filter"
          label="Class"
          value={classIds[0] ? String(classIds[0]) : "all"}
          onChange={(value) =>
            setClassIds(value === "all" ? [] : [Number(value)])
          }
          options={[
            { value: "all", label: "All classes" },
            ...reference.classes.map((item) => ({
              value: String(item.id),
              label: item.name,
            })),
          ]}
        />
      )}
      <FilterSelect
        id="student-year-filter"
        label="Academic year"
        value={yearId}
        onChange={setYearId}
        options={[
          { value: "all", label: "All years" },
          ...reference.academicYears.map((item) => ({
            value: String(item.id),
            label: item.name,
          })),
        ]}
      />
      <FilterSelect
        id="student-sort"
        label="Sort by"
        value={sortOption}
        onChange={setSortOption}
        options={[
          { value: "name:asc", label: "Student name A–Z" },
          { value: "name:desc", label: "Student name Z–A" },
          { value: "admission:asc", label: "Admission no. ascending" },
          { value: "admission:desc", label: "Admission no. descending" },
          { value: "newest:desc", label: "Newest admission first" },
          { value: "newest:asc", label: "Oldest admission first" },
        ]}
      />
      <div className="flex items-end">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Clear student filters"
          disabled={!hasFilters}
          onClick={() => {
            setQuery("");
            setStatus("active");
            setGender("all");
            setClassIds([]);
            setYearId("all");
            setSortOption("name:asc");
          }}
        >
          <X />
        </Button>
      </div>
    </div>
  );
}

function ClassMultiSelect({
  classes,
  selectedIds,
  onChange,
}: {
  classes: StudentReferenceData["classes"];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}) {
  const selected = new Set(selectedIds);
  const selectedLabel =
    selectedIds.length === 0
      ? "All classes"
      : selectedIds.length === 1
        ? (classes.find((item) => item.id === selectedIds[0])?.name ??
          "1 class")
        : `${selectedIds.length} classes`;

  return (
    <div className="field">
      <span id="student-class-filter-label" className="field-label">
        Classes
      </span>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button
            id="student-class-filter"
            type="button"
            variant="outline"
            className="h-10 w-full justify-between px-3 font-normal"
            aria-labelledby="student-class-filter-label student-class-filter-value"
          >
            <span id="student-class-filter-value" className="truncate">
              {selectedLabel}
            </span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            className="z-50 w-[min(20rem,calc(100vw-2rem))] rounded-lg border bg-popover p-2 text-popover-foreground shadow-md outline-none"
          >
            <div className="flex items-center justify-between gap-3 border-b px-2 pb-2">
              <p className="text-sm font-semibold">Select classes</p>
              <button
                type="button"
                className="rounded-sm px-2 py-1 text-xs font-medium text-primary outline-none hover:bg-brand-subtle focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onChange([])}
                disabled={selectedIds.length === 0}
              >
                Clear
              </button>
            </div>
            <div
              className="mt-1 max-h-72 overflow-y-auto"
              aria-label="Available classes"
            >
              {classes.map((schoolClass) => {
                const checked = selected.has(schoolClass.id);
                return (
                  <label
                    key={schoolClass.id}
                    className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={checked}
                      onChange={() =>
                        onChange(
                          checked
                            ? selectedIds.filter((id) => id !== schoolClass.id)
                            : [...selectedIds, schoolClass.id],
                        )
                      }
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2",
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background",
                      )}
                    >
                      {checked && <Check className="size-3" />}
                    </span>
                    <span>{schoolClass.name}</span>
                  </label>
                );
              })}
            </div>
            <Popover.Arrow className="fill-border" />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

function FilterSelect<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select
        id={id}
        className="native-select"
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
