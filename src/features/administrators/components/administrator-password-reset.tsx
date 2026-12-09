"use client";

import { useState } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AdministratorPasswordReset({
  userId,
  email,
  accessChangePending,
}: {
  userId: string;
  email: string;
  accessChangePending: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resetPassword() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/administrators/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, confirmationEmail: email, confirmed }),
      });
      const result: { temporaryPassword?: string; message?: string } =
        await response.json();
      if (response.ok && result.temporaryPassword) {
        setPassword(result.temporaryPassword);
        setConfirmed(false);
      } else {
        setError(
          result.message ?? "The temporary password could not be issued.",
        );
      }
    } catch {
      setError(
        "The result could not be confirmed. Reopen Manage and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="space-y-3 border-t pt-5">
      <h3 className="text-sm font-semibold">Password reset</h3>
      {password ? (
        <div className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
          <p className="font-medium wrap-anywhere" role="status">
            Temporary password issued for {email}
          </p>
          <code className="block font-mono break-all select-all">
            {password}
          </code>
          <p className="text-muted-foreground">
            Share it privately with the staff member before closing this window.
            They must replace it at their next sign-in.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPassword(null)}
          >
            Hide password
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Issuing a temporary password signs this person out on all devices.
          </p>
          <label className="flex min-h-10 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              checked={confirmed}
              disabled={pending}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span className="wrap-anywhere">
              I verified the identity of the person using {email}.
            </span>
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={!confirmed || pending || accessChangePending}
            onClick={resetPassword}
          >
            {pending ? <LoaderCircle className="animate-spin" /> : <KeyRound />}
            {pending
              ? "Issuing temporary password…"
              : "Issue temporary password"}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
