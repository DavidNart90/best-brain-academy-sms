import Link from "next/link";
import {
  Download,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  Upload,
  UserRoundPlus,
} from "lucide-react";
import { DataTablePagination } from "@/components/data-display/data-table-pagination";
import { DirectoryEmptyState } from "@/components/data-display/directory-empty-state";
import {
  PageState,
  PermissionDenied,
} from "@/components/data-display/page-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { StudentDirectoryTable } from "@/features/students/components/student-directory-table";
import { StudentFilters } from "@/features/students/components/student-filters";
import { StudentImportDialog } from "@/features/students/components/student-import-dialog";
import { studentListHref } from "@/features/students/student-list-query";
import {
  getStudentPage,
  getStudentReferenceData,
} from "@/features/students/server/queries";
import { requirePermission } from "@/lib/auth/access";
import { hasPermission } from "@/lib/permissions/contracts";

function DisabledAction({ children }: { children: React.ReactNode }) {
  return (
    <Button type="button" variant="outline" disabled>
      {children}
    </Button>
  );
}

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requirePermission("students.read");
  if (!context) return <PermissionDenied />;
  const rawQuery = await searchParams;
  const [result, reference] = await Promise.all([
    getStudentPage(rawQuery),
    getStudentReferenceData(),
  ]);
  const canManage = hasPermission(context, "students.manage");
  const canImport = hasPermission(context, "students.import");
  const canExport = hasPermission(context, "students.export");
  const canManageLifecycle = hasPermission(context, "people.lifecycle.manage");
  const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));
  const notice = Array.isArray(rawQuery.notice)
    ? rawQuery.notice[0]
    : rawQuery.notice;
  const exportHref = studentListHref(result.query, {
    pathname: "/api/students/export",
  });
  const printHref = studentListHref(result.query, {
    pathname: "/students/print",
  });

  return (
    <>
      <PageHeader
        title="Students"
        description="Find current students, review their enrollment context and onboard new records."
      >
        {canManage && (
          <Button asChild>
            <Link href="/students/new">
              <Plus /> Add student
            </Link>
          </Button>
        )}
      </PageHeader>

      {notice === "student-added" && (
        <div
          className="mb-5 rounded-lg border border-success/20 bg-success-soft px-4 py-3 text-sm font-medium text-success"
          role="status"
        >
          Student and first enrollment added successfully.
        </div>
      )}

      {result.allTotal === 0 ? (
        <DirectoryEmptyState
          title="Your student directory is ready"
          description="Start with one student or use the reviewed spreadsheet workflow for a larger intake. No student is saved until the final import confirmation."
          actions={[
            {
              label: "Add Student",
              description: "Create one complete student and enrollment record.",
              icon: UserRoundPlus,
              content: canManage ? (
                <Button asChild>
                  <Link href="/students/new">
                    <Plus /> Add Student
                  </Link>
                </Button>
              ) : (
                <DisabledAction>
                  <Plus /> Add Student
                </DisabledAction>
              ),
            },
            {
              label: "Download Excel Template",
              description:
                "Use the approved columns and school reference values.",
              icon: FileSpreadsheet,
              content: canImport ? (
                <Button asChild variant="outline">
                  <Link href="/api/students/template" prefetch={false}>
                    <FileDown /> Download Excel Template
                  </Link>
                </Button>
              ) : (
                <DisabledAction>
                  <FileDown /> Download Excel Template
                </DisabledAction>
              ),
            },
            {
              label: "Import Students",
              description: "Review every row before anything is saved.",
              icon: Upload,
              content: canImport ? (
                <StudentImportDialog />
              ) : (
                <DisabledAction>
                  <Upload /> Import Students
                </DisabledAction>
              ),
            },
          ]}
        />
      ) : (
        <section
          className="panel overflow-hidden"
          aria-labelledby="student-directory-title"
        >
          <div className="border-b p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="student-directory-title"
                  className="text-base font-semibold"
                >
                  Student directory
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {result.total} matching{" "}
                  {result.total === 1 ? "student" : "students"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {result.total > 0 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={printHref}>
                      <Printer /> Print sorted table
                    </Link>
                  </Button>
                )}
                {canImport && (
                  <>
                    <Button asChild variant="outline" size="sm">
                      <Link href="/api/students/template" prefetch={false}>
                        <FileSpreadsheet /> Template
                      </Link>
                    </Button>
                    <StudentImportDialog />
                  </>
                )}
                {canExport && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={exportHref} prefetch={false}>
                      <Download /> Export table
                    </Link>
                  </Button>
                )}
              </div>
            </div>
            <StudentFilters
              initial={result.query}
              reference={reference}
              multipleClasses
            />
          </div>

          {result.rows.length === 0 ? (
            <div className="p-5">
              <PageState
                title="No students match this search"
                description="Try a different name, admission number, status, class or academic year."
              />
            </div>
          ) : (
            <>
              <StudentDirectoryTable
                rows={result.rows}
                canManageLifecycle={canManageLifecycle}
              />
              <DataTablePagination
                page={result.page}
                pageCount={pageCount}
                pageSize={result.pageSize}
                total={result.total}
                itemLabel={result.total === 1 ? "student" : "students"}
                hrefForPage={(page) => studentListHref(result.query, { page })}
              />
            </>
          )}
        </section>
      )}
    </>
  );
}
