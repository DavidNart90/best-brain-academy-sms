import Link from "next/link";
import { StatusBadge } from "@/components/data-display/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { StudentDirectoryRow } from "../types";
import { StudentExitAction } from "./student-exit-action";

const statusLabels = {
  active: "Active",
  inactive: "Inactive",
  graduated: "Graduated",
  withdrawn: "Withdrawn",
} as const;

export function StudentDirectoryTable({
  rows,
  canManageLifecycle = false,
  printMode = false,
}: {
  rows: StudentDirectoryRow[];
  canManageLifecycle?: boolean;
  printMode?: boolean;
}) {
  return (
    <div
      className="table-scroll"
      tabIndex={printMode ? undefined : 0}
      role="region"
      aria-label={
        printMode ? "Printed student directory" : "Student directory table"
      }
    >
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/70 hover:bg-muted/70">
            <TableHead className="px-5">Student</TableHead>
            <TableHead>Admission no.</TableHead>
            <TableHead>Class</TableHead>
            <TableHead>Academic period</TableHead>
            <TableHead>Student location</TableHead>
            <TableHead>Guardian</TableHead>
            <TableHead>Status</TableHead>
            {canManageLifecycle && !printMode && (
              <TableHead className="pr-5 text-right">Actions</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((student) => (
            <TableRow key={student.id}>
              <TableCell className="px-5 py-4">
                {printMode ? (
                  <span className="font-semibold">{student.fullName}</span>
                ) : (
                  <Link
                    className="font-semibold hover:text-primary hover:underline"
                    href={`/students/${student.id}`}
                  >
                    {student.fullName}
                  </Link>
                )}
                <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                  {student.gender}
                </p>
              </TableCell>
              <TableCell className="font-mono text-xs">
                {student.admissionNumber}
              </TableCell>
              <TableCell>{student.className}</TableCell>
              <TableCell>
                <p>{student.academicYearName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {student.academicTermName}
                </p>
              </TableCell>
              <TableCell>{student.schoolLocationName}</TableCell>
              <TableCell>
                <p>{student.guardianName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {student.guardianPhone}
                </p>
              </TableCell>
              <TableCell>
                <StatusBadge status={statusLabels[student.status]} />
              </TableCell>
              {canManageLifecycle && !printMode && (
                <TableCell className="pr-5 text-right">
                  {student.status === "active" ? (
                    <StudentExitAction
                      studentId={student.id}
                      studentName={student.fullName}
                      admissionNumber={student.admissionNumber}
                    />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
