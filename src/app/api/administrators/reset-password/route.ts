import { type NextRequest } from "next/server";
import { administratorPasswordResetSchema } from "@/features/administrators/schemas";
import { guardApiRequest } from "@/lib/auth/api-access";
import {
  hasContentType,
  isTrustedMutationRequest,
  readBoundedJson,
  RequestBodyTooLargeError,
} from "@/lib/security/request";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function json(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: NextRequest) {
  if (!isTrustedMutationRequest(request))
    return json({ message: "This password reset request was blocked." }, 403);
  if (!hasContentType(request, "application/json"))
    return json({ message: "Send valid account details." }, 415);

  const access = await guardApiRequest("administrators.manage");
  if (!access.ok) return access.response;

  let input: unknown;
  try {
    input = await readBoundedJson(request, 2048);
  } catch (error) {
    return json(
      { message: "Send valid account details." },
      error instanceof RequestBodyTooLargeError ? 413 : 400,
    );
  }
  const parsed = administratorPasswordResetSchema.safeParse(input);
  if (!parsed.success)
    return json(
      { message: "Confirm that you verified the staff member’s identity." },
      400,
    );
  if (access.context.id === parsed.data.userId)
    return json(
      { message: "Use your profile to change your own password." },
      403,
    );

  const supabase = await createServerSupabaseClient(true);
  const result = await supabase.functions.invoke<{
    temporaryPassword?: string;
  }>("administrator-provision", {
    body: { operation: "reset_password", ...parsed.data },
  });
  if (result.error) {
    const context = "context" in result.error ? result.error.context : null;
    if (context instanceof Response) {
      if (context.status === 403)
        return json(
          {
            message:
              "You cannot reset this account. Check its status and sign-in email.",
          },
          403,
        );
      if (context.status === 429)
        return json(
          { message: "Too many account changes. Wait and try again." },
          429,
        );
    }
  }
  if (result.error || !result.data?.temporaryPassword)
    return json(
      {
        message:
          "The temporary password could not be issued. Reopen Manage and try again.",
      },
      503,
    );

  return json({ temporaryPassword: result.data.temporaryPassword });
}
