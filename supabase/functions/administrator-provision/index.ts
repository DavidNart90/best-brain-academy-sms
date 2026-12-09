import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.4";

type Invitation = {
  displayName: string;
  email: string;
  phone: string | null;
  role: "SUPER_ADMIN" | "ADMINISTRATOR" | "ACCOUNTANT" | "MANAGEMENT";
  status: "active" | "disabled";
  temporaryPassword: string;
};
type PreparedInvitation = Omit<Invitation, "temporaryPassword"> & {
  requestId: string;
};
type DeleteAccountRequest = {
  operation: "delete";
  userId: string;
  confirmationEmail: string;
};
type ChangeEmailRequest = {
  operation: "change_email";
  userId: string;
  email: string;
};
type ResetPasswordRequest = {
  operation: "reset_password";
  userId: string;
  confirmationEmail: string;
  confirmed: true;
};
type PreparedDeletion = {
  requestId: string;
  userId: string;
  email: string;
};
type PreparedEmailChange = {
  requestId: string;
  userId: string;
  oldEmail: string;
  newEmail: string;
};
const MAX_BODY_BYTES = 64 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "cache-control": "private, no-store",
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });

async function readBoundedText(request: Request) {
  const declaredLength = request.headers.get("content-length");
  if (
    declaredLength &&
    (!/^\d{1,12}$/.test(declaredLength) ||
      Number(declaredLength) > MAX_BODY_BYTES)
  )
    throw new RangeError("Request body is too large.");
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new RangeError("Request body is too large.");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

function isInvitation(value: unknown): value is Invitation {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.displayName === "string" &&
    typeof row.email === "string" &&
    typeof row.temporaryPassword === "string" &&
    row.temporaryPassword.length >= 12 &&
    row.temporaryPassword.length <= 128 &&
    /[a-z]/.test(row.temporaryPassword) &&
    /[A-Z]/.test(row.temporaryPassword) &&
    /[0-9]/.test(row.temporaryPassword) &&
    /[^A-Za-z0-9]/.test(row.temporaryPassword) &&
    (row.phone === null || typeof row.phone === "string") &&
    ["SUPER_ADMIN", "ADMINISTRATOR", "ACCOUNTANT", "MANAGEMENT"].includes(
      String(row.role),
    ) &&
    ["active", "disabled"].includes(String(row.status))
  );
}

function isDeleteAccountRequest(value: unknown): value is DeleteAccountRequest {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    row.operation === "delete" &&
    typeof row.userId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      row.userId,
    ) &&
    typeof row.confirmationEmail === "string" &&
    row.confirmationEmail.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.confirmationEmail)
  );
}

function isChangeEmailRequest(value: unknown): value is ChangeEmailRequest {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    row.operation === "change_email" &&
    typeof row.userId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      row.userId,
    ) &&
    typeof row.email === "string" &&
    row.email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)
  );
}

function isResetPasswordRequest(value: unknown): value is ResetPasswordRequest {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    row.operation === "reset_password" &&
    row.confirmed === true &&
    typeof row.userId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      row.userId,
    ) &&
    typeof row.confirmationEmail === "string" &&
    row.confirmationEmail.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.confirmationEmail)
  );
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST")
    return json({ message: "Method not allowed." }, 405);

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return json({ message: "A verified account is required." }, 401);
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    return json({ message: "Send JSON account details." }, 415);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceRoleKey)
    return json({ message: "Account service is not configured." }, 503);

  const caller = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: identity, error: identityError } = await caller.auth.getUser(
    authorization.slice(7),
  );
  if (identityError || !identity.user)
    return json({ message: "Your session could not be verified." }, 401);

  const rateLimit = await caller.rpc("consume_rate_limit", {
    rate_limit_bucket: "administrator-write",
  });
  const decision = rateLimit.data as {
    allowed?: boolean;
    retryAfter?: number;
  } | null;
  if (rateLimit.error || typeof decision?.allowed !== "boolean")
    return json(
      { message: "Account changes are temporarily unavailable." },
      503,
    );
  if (!decision.allowed) {
    const response = json(
      { message: "Too many account changes. Please wait and try again." },
      429,
    );
    response.headers.set(
      "retry-after",
      String(Math.max(1, Number(decision.retryAfter) || 1)),
    );
    return response;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(await readBoundedText(request));
  } catch (error) {
    return json(
      {
        message:
          error instanceof RangeError
            ? "The request is too large."
            : "Enter valid account details.",
      },
      error instanceof RangeError ? 413 : 400,
    );
  }

  if (isDeleteAccountRequest(payload)) {
    const prepared = await caller.rpc(
      "prepare_administrator_account_deletion",
      {
        p_target_user_id: payload.userId,
        p_confirmed_email: payload.confirmationEmail,
      },
    );
    if (prepared.error)
      return json(
        {
          message:
            prepared.error.code === "42501"
              ? "Your account cannot manage administrators."
              : prepared.error.code === "22023"
                ? prepared.error.message
                : prepared.error.code === "23505"
                  ? "An account deletion is already in progress."
                  : "The account cannot be deleted.",
        },
        prepared.error.code === "42501" ? 403 : 400,
      );

    const deletion = prepared.data as PreparedDeletion | null;
    if (
      !deletion?.requestId ||
      deletion.userId !== payload.userId ||
      deletion.email !== payload.confirmationEmail.trim().toLowerCase()
    )
      return json(
        { message: "The account deletion could not be prepared." },
        500,
      );

    const removed = await admin.auth.admin.deleteUser(payload.userId);
    if (removed.error) {
      await admin.rpc("finalize_administrator_account_deletion", {
        p_request_id: deletion.requestId,
        p_succeeded: false,
        p_error_message: "Auth account deletion failed.",
      });
      return json(
        {
          message:
            "The account could not be deleted. If it has recorded school activity, disable it instead.",
        },
        409,
      );
    }

    let finalized = await admin.rpc("finalize_administrator_account_deletion", {
      p_request_id: deletion.requestId,
      p_succeeded: true,
      p_error_message: null,
    });
    if (finalized.error) {
      finalized = await admin.rpc("finalize_administrator_account_deletion", {
        p_request_id: deletion.requestId,
        p_succeeded: true,
        p_error_message: null,
      });
    }
    if (finalized.error)
      return json(
        {
          message:
            "The login was deleted, but its audit record needs administrator review.",
        },
        500,
      );

    return json({
      deleted: true,
      userId: payload.userId,
      message: "Account deleted.",
    });
  }

  if (isChangeEmailRequest(payload)) {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const prepared = await caller.rpc("prepare_administrator_email_change", {
      p_target_user_id: payload.userId,
      p_new_email: normalizedEmail,
    });
    if (prepared.error)
      return json(
        {
          message:
            prepared.error.code === "42501"
              ? "Your account cannot manage administrators."
              : prepared.error.code === "22023" ||
                  prepared.error.code === "23505"
                ? prepared.error.message
                : "The login email could not be prepared.",
        },
        prepared.error.code === "42501" ? 403 : 400,
      );

    const change = prepared.data as PreparedEmailChange | null;
    if (
      !change?.requestId ||
      change.userId !== payload.userId ||
      change.newEmail !== normalizedEmail
    )
      return json({ message: "The login email could not be prepared." }, 500);

    const updated = await admin.auth.admin.updateUserById(payload.userId, {
      email: normalizedEmail,
      email_confirm: true,
    });
    if (updated.error || updated.data.user.email !== normalizedEmail) {
      const failed = await admin.rpc("fail_administrator_email_change", {
        p_request_id: change.requestId,
        p_error_message: "Auth email update failed.",
      });
      const failure = failed.data as { status?: string } | null;
      if (!failed.error && failure?.status === "completed")
        return json({
          updated: true,
          userId: payload.userId,
          email: normalizedEmail,
          message: "Login email updated.",
        });
      return json(
        {
          message:
            updated.error?.message?.toLowerCase().includes("registered") ||
            updated.error?.message?.toLowerCase().includes("already")
              ? "Another account already uses that email address."
              : "The login email could not be updated.",
        },
        409,
      );
    }

    return json({
      updated: true,
      userId: payload.userId,
      email: normalizedEmail,
      message: "Login email updated.",
    });
  }

  if (isResetPasswordRequest(payload)) {
    const targetId = payload.userId.toLowerCase();
    const email = payload.confirmationEmail.toLowerCase();
    const authorized = await caller.rpc("authorize_staff_password_reset", {
      p_target_id: targetId,
      p_confirmed_email: email,
    });
    if (authorized.error)
      return json(
        { message: "Password recovery is temporarily unavailable." },
        503,
      );
    if (typeof authorized.data !== "string")
      return json({ message: "You cannot reset this account." }, 403);

    const entropy = crypto.getRandomValues(new Uint8Array(18));
    const temporaryPassword = `Aa1!${btoa(String.fromCharCode(...entropy))}`;
    const updated = await admin.auth.admin.updateUserById(targetId, {
      password: temporaryPassword,
      app_metadata: {
        school_password_reset: {
          actorId: identity.user.id,
          sessionId: authorized.data,
          email,
        },
      },
    });
    if (updated.error || updated.data.user?.id !== targetId)
      return json(
        { message: "The temporary password could not be issued." },
        409,
      );

    return json({ temporaryPassword });
  }

  const invitations = (payload as { invitations?: unknown })?.invitations;
  if (
    !Array.isArray(invitations) ||
    invitations.length < 1 ||
    invitations.length > 100 ||
    !invitations.every(isInvitation)
  )
    return json({ message: "Create between 1 and 100 valid accounts." }, 400);

  const prepared = await caller.rpc("prepare_administrator_invitations", {
    payload: invitations.map((account) => ({
      displayName: account.displayName,
      email: account.email,
      phone: account.phone,
      role: account.role,
      status: account.status,
    })),
  });
  if (prepared.error)
    return json(
      {
        message:
          prepared.error.message || "The accounts could not be prepared.",
      },
      prepared.error.code === "42501" ? 403 : 400,
    );

  const requests = (prepared.data as { requests?: PreparedInvitation[] })
    ?.requests;
  if (!Array.isArray(requests))
    return json({ message: "The account batch could not be prepared." }, 500);

  const results: Array<{ email: string; ok: boolean; message: string }> = [];
  for (const row of requests) {
    const input = invitations.find(
      (candidate) => candidate.email === row.email,
    );
    if (!input) {
      results.push({
        email: row.email,
        ok: false,
        message: "Account details were not available.",
      });
      continue;
    }
    const created = await admin.auth.admin.createUser({
      email: row.email,
      password: input.temporaryPassword,
      email_confirm: true,
      user_metadata: { display_name: row.displayName, phone: row.phone },
    });
    if (created.error || !created.data.user) {
      await admin.rpc("finalize_administrator_invitation", {
        request_id: row.requestId,
        target_user_id: null,
        succeeded: false,
        error_message: created.error?.message ?? "Account provider failed.",
      });
      results.push({
        email: row.email,
        ok: false,
        message: "Account could not be created.",
      });
      continue;
    }

    const finalized = await admin.rpc("finalize_administrator_invitation", {
      request_id: row.requestId,
      target_user_id: created.data.user.id,
      succeeded: true,
      error_message: null,
    });
    if (finalized.error) {
      await admin.auth.admin.deleteUser(created.data.user.id);
      await admin.rpc("finalize_administrator_invitation", {
        request_id: row.requestId,
        target_user_id: null,
        succeeded: false,
        error_message: "Role setup failed.",
      });
    }
    results.push({
      email: row.email,
      ok: !finalized.error,
      message: finalized.error
        ? "Account created, but role setup needs administrator review."
        : "Account created.",
    });
  }

  const createdCount = results.filter((result) => result.ok).length;
  return json({
    createdCount,
    failedCount: results.length - createdCount,
    results,
    message:
      createdCount === results.length
        ? `${createdCount} account${createdCount === 1 ? "" : "s"} created.`
        : `${createdCount} created; ${results.length - createdCount} need review.`,
  });
});
