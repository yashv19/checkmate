import { useState, type FormEvent } from "react";
import { ChevronsUpDown, Ellipsis, Plus } from "lucide-react";
import type { TodoListRecord } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ListEmoji } from "./list-emoji";
import { createTodoList, deleteTodoList, generalListId, updateTodoList } from "./storage";

export function listName(list: TodoListRecord) {
  return list.name.trim() ? list.name : "Untitled list";
}

export function ListControls({ list, lists, selectList }: {
  list: TodoListRecord;
  lists: TodoListRecord[];
  selectList: (id: string) => void;
}) {
  const [editing, setEditing] = useState<"create" | "rename">();
  const [deleteTarget, setDeleteTarget] = useState<TodoListRecord>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    if (typeof name !== "string" || !name.trim()) return;
    void save(async () => {
      if (editing === "create") selectList(await createTodoList(name.trim()));
      else await updateTodoList(list.id, current => { current.name = name.trim(); });
      setEditing(undefined);
    }, "Could not save the list name.");
  }

  return (
    <header className="space-y-2 border-b pb-2">
      <h1 className="sr-only">Todo</h1>
      <div className="flex flex-wrap items-center gap-2">
        {list.id !== generalListId && (
          <ListEmoji id={list.emojiId} onSelect={emojiId => {
            void save(() => updateTodoList(list.id, current => { current.emojiId = emojiId; }), "Could not save the list emoji.");
          }} />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" aria-label={`Choose todo list: ${listName(list)}`} className="min-w-0 max-w-full">
              <span className="truncate">{listName(list)}</span><ChevronsUpDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-auto">
            <DropdownMenuRadioGroup value={list.id} onValueChange={id => {
              setEditing(undefined);
              setError("");
              selectList(id);
            }}>
              {lists.map(option => <DropdownMenuRadioItem key={option.id} value={option.id}>{listName(option)}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {list.id !== generalListId && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="List actions"><Ellipsis /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => { setError(""); setEditing("rename"); }}>Rename list</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => { setError(""); setDeleteTarget(list); }}>Delete list</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button variant="ghost" className="ml-auto" onClick={() => { setError(""); setEditing("create"); }}><Plus /> New List</Button>
      </div>
      {editing && (
        <form key={`${list.id}-${editing}`} onSubmit={saveName} className="flex flex-wrap items-center gap-2">
          <Input name="name" aria-label="List name" placeholder="List name"
            defaultValue={editing === "rename" ? list.name : ""} className="min-w-32 flex-1" autoFocus required />
          <Button type="submit" disabled={busy}>{editing === "create" ? "Create list" : "Save name"}</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>Cancel</Button>
        </form>
      )}
      {!deleteTarget && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!busy && !open) setDeleteTarget(undefined); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget && listName(deleteTarget)}?</AlertDialogTitle>
            <AlertDialogDescription>Its active and completed todos will move to General.</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={busy} onClick={() => {
              if (!deleteTarget) return;
              void save(async () => {
                await deleteTodoList(deleteTarget.id);
                setDeleteTarget(undefined);
                selectList(generalListId);
              }, "Could not delete the list.");
            }}>Delete list</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
}
