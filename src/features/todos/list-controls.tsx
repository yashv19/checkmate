import { useId, useState, type FormEvent, type ReactNode } from "react";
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
import { ListEmoji } from "./list-emoji";
import { createTodoList, deleteTodoList, generalListId, reorderTodoList, updateTodoList } from "./storage";

export function listName(list: Pick<TodoListRecord, "name">) {
  return list.name.trim() ? list.name : "Untitled list";
}

export function NewListControl() {
  const [creating, setCreating] = useState(false);

  return (
    <header className="space-y-2">
      <h1 className="sr-only">Todo</h1>
      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => setCreating(true)}><Plus /> New List</Button>
      </div>
      {creating && <ListNameForm submitLabel="Create list" onCancel={() => setCreating(false)}
        onSave={async name => {
          await createTodoList(name);
          setCreating(false);
        }} />}
    </header>
  );
}

function ListNameForm({ name, submitLabel, onSave, onCancel }: {
  name?: string;
  submitLabel: string;
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("name");
    if (busy || typeof value !== "string" || !value.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onSave(value.trim());
    } catch (error) {
      console.error(error);
      setError("Could not save the list name.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input name="name" aria-label="List name" placeholder="List name"
        defaultValue={name} className="min-w-32 flex-1" autoFocus required />
      <Button type="submit" disabled={busy}>{submitLabel}</Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
      {error && <p role="alert" className="basis-full text-sm text-destructive">{error}</p>}
    </form>
  );
}

export function TodoListPanel({ list, canMoveUp, canMoveDown, children }: {
  list: TodoListRecord;
  canMoveUp: boolean;
  canMoveDown: boolean;
  children: (expanded: boolean) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const contentId = useId();
  const name = listName(list);
  const isGeneral = list.id === generalListId;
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
      <div className="flex items-center gap-2 border-b">
        <h2 className="min-w-0 flex-1">
          <Button variant="ghost" aria-expanded={expanded} aria-controls={contentId}
            className="w-full justify-start font-semibold" onClick={() => setExpanded(open => !open)}>
            <ChevronDown className={expanded ? undefined : "-rotate-90"} />
            <span className="truncate">{name}</span>
          </Button>
        </h2>
        {!isGeneral && (
          <ListEmoji id={list.emojiId} onSelect={emojiId => {
            void save(() => updateTodoList(list.id, current => { current.emojiId = emojiId; }), "Could not save the list emoji.");
          }} />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="List actions"><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={!canMoveUp || busy} onSelect={() => {
              void save(() => reorderTodoList(list.id, -1), "Could not move the list.");
            }}><ArrowUp /> Move list up</DropdownMenuItem>
            <DropdownMenuItem disabled={!canMoveDown || busy} onSelect={() => {
              void save(() => reorderTodoList(list.id, 1), "Could not move the list.");
            }}><ArrowDown /> Move list down</DropdownMenuItem>
            {!isGeneral && <>
              <DropdownMenuItem onSelect={() => { setError(""); setExpanded(true); setRenaming(true); }}>Rename list</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => { setError(""); setConfirmDelete(true); }}>Delete list</DropdownMenuItem>
            </>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {!confirmDelete && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div id={contentId} hidden={!expanded}>
        {renaming && <ListNameForm name={list.name} submitLabel="Save name" onCancel={() => setRenaming(false)}
          onSave={async name => {
            await updateTodoList(list.id, current => { current.name = name; });
            setRenaming(false);
          }} />}
        {children(expanded)}
      </div>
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
