import { guardApiRequest } from "@/lib/auth/api-access";
import { getStudentExportRows } from "@/features/students/server/queries";
import { buildStudentExport } from "@/features/students/server/workbooks";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await guardApiRequest("students.export", "data-export");
  if (!access.ok) return access.response;
  try {
    const searchParams = new URL(request.url).searchParams;
    const params: Record<string, string | string[]> = {};
    for (const key of new Set(searchParams.keys())) {
      const values = searchParams.getAll(key);
      const [first = "", ...remaining] = values;
      params[key] = remaining.length === 0 ? first : values;
    }
    const workbook = await buildStudentExport(
      await getStudentExportRows(params),
    );
    return new Response(workbook, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition":
          'attachment; filename="best-brain-students.xlsx"',
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json(
      { message: "The student export could not be created." },
      { status: 500 },
    );
  }
}
