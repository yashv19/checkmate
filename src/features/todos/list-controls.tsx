import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, Plus } from "lucide-react";
import type { TodoListRecord } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ListEmoji, ListEmojiIcon } from "./list-emoji";
import { createTodoList, deleteTodoList, generalListId, reorderTodoList, updateTodoList } from "./storage";

export function listName(list: Pick<TodoListRecord, "name">) {
  return list.name.trim() ? list.name : "Untitled list";
}

export function NewListControl() {
  const [creating, setCreating] = useState(false);

  return (
    <header className="flex justify-end">
      <h1 className="sr-only">Todo</h1>
      <ListNameDialog open={creating} onOpenChange={setCreating} title="New List" submitLabel="Create list"
        trigger={<Button variant="outline" size="sm"><Plus /> New List</Button>}
        onSave={async name => { await createTodoList(name); }} />
    </header>
  );
}

function ListNameDialog({ open, onOpenChange, title, name, submitLabel, onSave, trigger, returnFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  name?: string;
  submitLabel: string;
  onSave: (name: string) => Promise<void>;
  trigger?: ReactNode;
  returnFocus?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function changeOpen(next: boolean) {
    if (busy) return;
    setError("");
    onOpenChange(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("name");
    if (busy || typeof value !== "string" || !value.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onSave(value.trim());
      onOpenChange(false);
    } catch (error) {
      console.error(error);
      setError("Could not save the list name.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={event => {
        if (!returnFocus) return;
        event.preventDefault();
        returnFocus();
      }}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Input name="name" aria-label="List name" placeholder="List name" defaultValue={name} required />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TodoListPanel({ list, canMoveUp, canMoveDown, children }: {
  list: TodoListRecord;
  canMoveUp: boolean;
  canMoveDown: boolean;
  children: (expanded: boolean) => ReactNode;
}) {
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const contentId = useId();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const openingRename = useRef(false);
  const name = listName(list);
  const isGeneral = list.id === generalListId;
  const expanded = !list.collapsed;
  const { setNodeRef } = useDroppable({
    id: `list:${list.id}`,
    data: { listId: list.id, kind: "list", keyboardTarget: !expanded || !list.items.some(item => !item.completed) },
  });

  async function save(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      console.error(error);
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li ref={setNodeRef}>
      <div className="flex items-center border-b">
        {isGeneral ? (
          <span className="flex size-11 shrink-0 items-center justify-center text-2xl md:text-3xl"><ListEmojiIcon id="ballot_box_with_check" /></span>
        ) : (
          <ListEmoji id={list.emojiId} onSelect={emojiId => {
            void save(() => updateTodoList(list.id, current => { current.emojiId = emojiId; }), "Could not save the list emoji.");
          }} />
        )}
        <h2 className="min-w-0 flex-1">
          <Button variant="ghost" aria-expanded={expanded} aria-controls={contentId}
            className="h-12 w-full justify-start px-2 text-2xl font-bold md:text-3xl" onClick={() => {
              void save(() => updateTodoList(list.id, current => {
                current.collapsed = !current.collapsed;
              }), "Could not save whether the list is collapsed.");
            }}>
            <span className="truncate">{name}</span>
            <ChevronDown className={expanded ? undefined : "-rotate-90"} />
          </Button>
        </h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={menuTrigger} variant="ghost" size="icon" aria-label="List actions"><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onCloseAutoFocus={event => {
            if (openingRename.current) event.preventDefault();
          }}>
            <DropdownMenuItem disabled={!canMoveUp || busy} onSelect={() => {
              void save(() => reorderTodoList(list.id, -1), "Could not move the list.");
            }}><ArrowUp /> Move list up</DropdownMenuItem>
            <DropdownMenuItem disabled={!canMoveDown || busy} onSelect={() => {
              void save(() => reorderTodoList(list.id, 1), "Could not move the list.");
            }}><ArrowDown /> Move list down</DropdownMenuItem>
            {!isGeneral && <>
              <DropdownMenuItem onSelect={() => {
                setError("");
                openingRename.current = true;
                setRenaming(true);
              }}>Rename list</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => { setError(""); setConfirmDelete(true); }}>Delete list</DropdownMenuItem>
            </>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {!confirmDelete && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div id={contentId} hidden={!expanded}>{children(expanded)}</div>
      {!isGeneral && <ListNameDialog open={renaming} onOpenChange={setRenaming} name={list.name}
        title="Rename list" submitLabel="Save name"
        returnFocus={() => {
          openingRename.current = false;
          menuTrigger.current?.focus();
        }}
        onSave={name => updateTodoList(list.id, current => { current.name = name; })} />}
      {!isGeneral && (
        <AlertDialog open={confirmDelete} onOpenChange={open => { if (!busy) setConfirmDelete(open); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
              <AlertDialogDescription>Its active and completed todos will move to General.</AlertDialogDescription>
            </AlertDialogHeader>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
              <Button variant="destructive" disabled={busy} onClick={() => {
                void save(() => deleteTodoList(list.id), "Could not delete the list.");
              }}>Delete list</Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}
