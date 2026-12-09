"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function ForgotPasswordHelp() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-10 items-center rounded-sm text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Forgot password?
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reset your password</DialogTitle>
          <DialogDescription>
            Contact the school’s Super Administrator with your staff email. Once
            they verify your identity, they’ll give you a temporary password.
          </DialogDescription>
        </DialogHeader>
        <p className="px-6 py-5 text-sm leading-6 text-muted-foreground">
          Sign in here with the temporary password. You’ll be asked to choose a
          new one before opening the school workspace.
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Back to sign in</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
