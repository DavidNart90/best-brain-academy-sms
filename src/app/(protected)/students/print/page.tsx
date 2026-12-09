import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  PageState,
  PermissionDenied,
} from "@/components/data-display/page-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DocumentHeader } from "@/features/finance/components/document-header";
import { PrintInvoiceButton } from "@/features/finance/components/print-invoice-button";
import { StudentDirectoryTable } from "@/features/students/components/student-directory-table";
import {
  getStudentPage,
  getStudentReferenceData,
  getStudentReportIdentity,
} from "@/features/students/server/queries";
import {
  studentListHref,
  studentSortLabel,
} from "@/features/students/student-list-query";
import { requirePermission } from "@/lib/auth/access";

const statusLabels = {
  active: "Active students",
  inactive: "Inactive students",
  graduated: "Graduated students",
  withdrawn: "Withdrawn students",
  all: "All statuses",
} as const;

const genderLabels = {
  female: "Female",
  male: "Male",
  all: "All genders",
} as const;

export default async function StudentDirectoryPrintPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requirePermission("students.read");
  if (!context) return <PermissionDenied />;

  const rawQuery = await searchParams;
  const [result, reference, identity] = await Promise.all([
    getStudentPage(rawQuery, { mode: "print" }),
    getStudentReferenceData(),
    getStudentReportIdentity(),
  ]);
  const selectedClassIds = new Set(result.query.classIds);
  const selectedClassNames = reference.classes
    .filter((item) => selectedClassIds.has(item.id))
    .map((item) => item.name);
  const selectedYear = reference.academicYears.find(
    (item) => item.id === result.query.academicYearId,
  );
  const generatedOn = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <>
      <PageHeader
        title="Print student directory"
        description="This report keeps the selected classes, filters and table sort order."
      >
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={studentListHref(result.query)}>
              <ArrowLeft /> Back to students
            </Link>
          </Button>
          {result.rows.length > 0 && <PrintInvoiceButton />}
        </div>
      </PageHeader>

      {result.rows.length === 0 ? (
        <PageState
          kind="empty"
          title="No students to print"
          description="Return to the student directory and adjust the active filters."
        />
      ) : (
        <section className="student-directory-report report-document panel overflow-hidden">
          <div className="p-5 sm:p-6">
            <DocumentHeader
              title="Student Directory"
              reference={`${result.total} matching ${result.total === 1 ? "student" : "students"}`}
              identity={identity}
            >
              <p className="mt-1 text-xs text-muted-foreground">
                Generated {generatedOn}
              </p>
            </DocumentHeader>
            <dl className="mt-5 grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-3">
              <ReportFilter
                label="Search"
                value={result.query.q || "All students"}
              />
              <ReportFilter
                label="Classes"
                value={
                  selectedClassNames.length > 0
                    ? selectedClassNames.join(", ")
                    : "All classes"
                }
              />
              <ReportFilter
                label="Student scope"
                value={`${statusLabels[result.query.status]} · ${genderLabels[result.query.gender]}`}
              />
              <ReportFilter
                label="Academic year"
                value={selectedYear?.name ?? "All academic years"}
              />
              <ReportFilter
                label="Sort order"
                value={studentSortLabel(result.query)}
              />
              <ReportFilter
                label="Rows represented"
                value={String(result.rows.length)}
              />
            </dl>
          </div>
          {result.truncated && (
            <p className="mx-5 mb-4 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning sm:mx-6">
              This print view is limited to the first 1,000 matching students.
              Narrow the filters before printing the complete directory.
            </p>
          )}
          <StudentDirectoryTable rows={result.rows} printMode />
        </section>
      )}
    </>
  );
}

function ReportFilter({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}
