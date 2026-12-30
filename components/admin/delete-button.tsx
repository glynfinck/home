"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { ActionResult } from "@/lib/actions/admin";
import { setOff } from "@/lib/on-the-way";

export type DeleteProps = {
  /** What it is, with a capital: "Post". */
  label: string;
  description: string;
  action: () => Promise<ActionResult>;
  redirectTo?: string;
};

export function DeleteButton(props: DeleteProps) {
  return (
    <DeleteDialog
      {...props}
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Delete ${props.label}`}>
          <Trash2 className="size-4 text-destructive" />
        </Button>
      }
    />
  );
}

/**
 * The question before anything is deleted. It opens from its own `trigger`,
 * or from somewhere else, such as a menu item, with `open` and `onOpenChange`.
 */
export function DeleteDialog({
  label,
  description,
  action,
  redirectTo,
  trigger,
  open,
  onOpenChange,
}: DeleteProps & {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  function run() {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${label} deleted`);
      if (redirectTo) {
        setOff(redirectTo);
        router.push(redirectTo);
      }
      router.refresh();
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {trigger ? <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger> : null}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {label.toLowerCase()}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending}>
            {pending ? <Spinner /> : null} Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
