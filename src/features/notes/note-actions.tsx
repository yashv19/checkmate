"use client";

import { useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { EllipsisVertical, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteNote } from "./storage";

export function NoteActions({ id, label = "Note actions", className }: {
  id: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setDeleting(true);
    setError("");
    try {
      await deleteNote(id);
      setConfirmDelete(false);
      if (pathname === `/notes/${encodeURIComponent(id)}`) router.replace("/");
    } catch (error) {
      console.error(error);
      setError("Could not delete this note.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} size="icon-sm" variant="ghost" className={className} aria-label={label}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={event => {
          if (openingDialog.current) event.preventDefault();
        }}>
          <DropdownMenuItem variant="destructive" onSelect={() => {
            openingDialog.current = true;
            setError("");
            setConfirmDelete(true);
          }}>
            <Trash2 /> Delete note
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmDelete} onOpenChange={open => { if (!deleting) setConfirmDelete(open); }}>
        <AlertDialogContent onCloseAutoFocus={event => {
          event.preventDefault();
          openingDialog.current = false;
          trigger.current?.focus();
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription>This permanently deletes the note from this browser.</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={deleting} onClick={remove}>Delete</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
