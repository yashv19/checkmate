"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRightLeft, GripVertical, ListMinus, Pencil, Trash2 } from "lucide-react";
import type { TodoItem, TodoListRecord } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ListControls, listName } from "./list-controls";
import {
  generalListId, initializeTodoLists, moveTodo, readTodoLists, takeTodo, updateTodoList,
} from "./storage";

export function TodoList() {
  const [initialized, setInitialized] = useState(false);
  const [migrationError, setMigrationError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, selectList] = useState(generalListId);

  useEffect(() => {
    let active = true;
    initializeTodoLists().then(() => {
      if (active) setInitialized(true);
    }).catch(error => {
      console.error(error);
      if (active) setMigrationError(true);
    });
    return () => { active = false; };
  }, [attempt]);

  const result = useLiveQuery(async () => {
    if (!initialized) return;
    try {
      return { lists: await readTodoLists() };
    } catch (error) {
      console.error(error);
      return { error: "Could not load todo lists." };
    }
  }, [initialized]);

  if (migrationError) return (
    <div className="space-y-2">
      <p role="alert" className="text-destructive">Could not initialize todo lists. Existing saved data was preserved.</p>
      <Button variant="outline" onClick={() => { setMigrationError(false); setAttempt(count => count + 1); }}>Retry</Button>
    </div>
  );
  if (result?.error) return <p role="alert">{result.error}</p>;
  if (!result?.lists) return <p role="status">Loading todos…</p>;

  const list = result.lists.find(list => list.id === selectedId)
    ?? result.lists.find(list => list.id === generalListId);
  if (!list) return <p role="alert">General is missing from the todo lists.</p>;

  return (
    <section className="mx-auto max-w-[60rem] md:w-[90%]">
      <ListControls list={list} lists={result.lists} selectList={selectList} />
      <ListItems key={list.id} list={list} lists={result.lists} />
    </section>
  );
}

function ListItems({ list, lists }: { list: TodoListRecord; lists: TodoListRecord[] }) {
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, {
    coordinateGetter: sortableKeyboardCoordinates,
  }));
  const active = list.items.filter(item => !item.completed);
  const completed = list.items.filter(item => item.completed);
  const destinations = lists.filter(other => other.id !== list.id);

  async function save(action: () => Promise<void>) {
    setError("");
    try {
      await action();
      return true;
    } catch (error) {
      console.error(error);
      setError("Could not save changes to the todo list.");
      return false;
    }
  }

  function change(update: (current: TodoListRecord) => void) {
    return save(() => updateTodoList(list.id, update));
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || adding) return;
    setAdding(true);
    const item: TodoItem = { id: crypto.randomUUID(), text: draft, completed: false };
    if (await change(current => { current.items.unshift(item); })) {
      setDraft(value => value === item.text ? "" : value);
    }
    setAdding(false);
  }

  function reorder({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    void change(current => {
      const from = current.items.findIndex(item => item.id === active.id && !item.completed);
      const to = current.items.findIndex(item => item.id === over.id && !item.completed);
      if (from < 0 || to < 0) throw new Error("A reordered todo is no longer active.");
      const [item] = current.items.splice(from, 1);
      current.items.splice(to, 0, item);
    });
  }

  function setCompleted(id: string, completed: boolean) {
    void change(current => {
      const item = takeTodo(current, id);
      item.completed = completed;
      if (completed) current.items.push(item);
      else current.items.unshift(item);
    });
  }

  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <form onSubmit={add} className="flex min-h-[42px] items-center gap-3 rounded-md px-3">
        <Checkbox disabled aria-hidden="true" className="size-[18px] rounded-[3px] border-ring opacity-60" />
        <Input className="h-9 flex-1 border-0 px-0 shadow-none focus-visible:ring-0" aria-label="New todo" placeholder="Write something" value={draft} onChange={event => setDraft(event.target.value)} />
        <Button type="submit" size="sm" className="md:sr-only md:focus:not-sr-only" disabled={!draft.trim() || adding}>Add</Button>
      </form>
      <DndContext id="todo-list" collisionDetection={closestCenter} sensors={sensors} onDragEnd={reorder}>
        <SortableContext items={active.map(item => item.id)} strategy={verticalListSortingStrategy}>
          <ul aria-label="Active todos">
            {active.map(item => (
              <SortableRow key={item.id} item={item}
                onUpdate={text => change(current => {
                  const todo = current.items.find(todo => todo.id === item.id);
                  if (!todo) throw new Error("The todo no longer exists.");
                  todo.text = text;
                })}
                onDelete={() => change(current => { takeTodo(current, item.id); })}
                onComplete={() => setCompleted(item.id, true)}>
                {destinations.length > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${item.text} to another list`}><ArrowRightLeft /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-auto">
                      {destinations.map(destination => (
                        <DropdownMenuItem key={destination.id} onSelect={() => {
                          void save(() => moveTodo(item.id, list.id, destination.id));
                        }}>{listName(destination)}</DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </SortableRow>
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <section className="mx-1 mt-1 border-t" aria-labelledby="completed-heading">
        <div className="flex min-h-[42px] items-center justify-between">
          <h2 id="completed-heading" className="pl-1 text-xs italic text-muted-foreground">Completed</h2>
          <Button size="sm" variant="ghost" disabled={!completed.length}
            onClick={() => change(current => { current.items = current.items.filter(item => !item.completed); })}><ListMinus /> Clear</Button>
        </div>
        <ul>
          {completed.map(item => (
            <li key={item.id} className="flex min-h-[42px] items-center px-2 text-muted-foreground">
              <label className="flex items-center gap-3">
                <Checkbox className="size-[18px] rounded-[3px] border-ring" aria-label={`Restore ${item.text}`} checked onCheckedChange={() => setCompleted(item.id, false)} />
                <span className="break-all italic">{item.text}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function SortableRow({ item, onUpdate, onDelete, onComplete, children }: {
  item: TodoItem;
  onUpdate: (text: string) => Promise<boolean>;
  onDelete: () => void;
  onComplete: () => void;
  children?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const { setNodeRef, setActivatorNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id: item.id });

  return (
    <li ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative flex min-h-[42px] items-center gap-3 rounded-md px-3 hover:bg-muted ${isDragging ? "z-10 bg-muted shadow-sm" : ""}`}>
      <Checkbox className="size-[18px] rounded-[3px] border-ring" aria-label={`Complete ${item.text}`} checked={false} onCheckedChange={onComplete} />
      {editing ? (
        <form className="min-w-0 flex-1" onSubmit={async event => {
          event.preventDefault();
          const todo = new FormData(event.currentTarget).get("todo");
          if (typeof todo !== "string" || !todo.trim()) return;
          if (await onUpdate(todo)) setEditing(false);
        }}>
          <Input name="todo" aria-label="Todo text" defaultValue={item.text}
            autoFocus required onBlur={() => setEditing(false)} onKeyDown={event => {
              if (event.key === "Escape") setEditing(false);
            }} />
        </form>
      ) :
        <span className="min-w-0 flex-1 break-words">{item.text}</span>}
      <div className="flex shrink-0 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100">
        <Button size="icon-sm" variant="ghost" aria-label="Edit todo" onClick={() => setEditing(true)}><Pencil /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Delete todo" onClick={onDelete}><Trash2 /></Button>
        {children}
        <Button size="icon-sm" variant="ghost" className="touch-none cursor-grab"
          ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Reorder ${item.text}`}>
          <GripVertical />
        </Button>
      </div>
    </li>
  );
}
