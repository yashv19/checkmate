"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ListMinus, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SectionEmoji } from "./section-emoji";
import { readTodos, writeTodos, type TodoItem, type TodoState } from "./storage";

export function TodoList() {
  const [state, setState] = useState<TodoState>();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, {
    coordinateGetter: sortableKeyboardCoordinates,
  }));

  useEffect(() => {
    function load() {
      try {
        setState(readTodos());
        setError("");
      } catch (error) {
        setError(error instanceof Error ? error.message : "Could not load todos.");
      }
    }
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);

  function change(update: (current: TodoState) => TodoState) {
    try {
      const next = update(readTodos());
      writeTodos(next);
      setState(next);
      setError("");
      return true;
    } catch (error) {
      console.error(error);
      setError("Could not save changes to the todo list.");
      return false;
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return;
    const item: TodoItem = { id: crypto.randomUUID(), type: "todo_list_item", todo: draft };
    if (change(current => ({ ...current, todos: [...current.todos, item] }))) setDraft("");
  }

  function reorder({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    change(current => {
      const from = current.todos.findIndex(item => item.id === active.id);
      const to = current.todos.findIndex(item => item.id === over.id);
      if (from < 0 || to < 0) throw new Error("A reordered item no longer exists.");
      return { ...current, todos: arrayMove(current.todos, from, to) };
    });
  }

  const active = state ? [...state.todos].reverse() : [];

  return (
    <section className="mx-auto max-w-[60rem] md:w-[90%]">
      <header className="flex justify-end border-b">
        <h1 className="sr-only">Todo</h1>
        <Button variant="ghost" disabled={!state} onClick={() => {
          const section: TodoItem = { id: crypto.randomUUID(), type: "section_header", todo: "New Section", emojiId: "card_index_dividers" };
          change(current => ({ ...current, todos: [...current.todos, section] }));
        }}><Plus /> New Section</Button>
      </header>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!state && !error && <p role="status">Loading todos…</p>}
      {state && <>
        <form onSubmit={add} className="flex min-h-[42px] items-center gap-3 rounded-md px-3">
          <Checkbox disabled aria-hidden="true" className="size-[18px] rounded-[3px] border-ring opacity-60" />
          <Input className="h-9 flex-1 border-0 px-0 shadow-none focus-visible:ring-0" aria-label="New todo" placeholder="Write something" value={draft} onChange={event => setDraft(event.target.value)} autoFocus />
          <Button type="submit" size="sm" className="md:sr-only md:focus:not-sr-only" disabled={!draft.trim()}>Add</Button>
        </form>
        <DndContext id="todo-list" collisionDetection={closestCenter} sensors={sensors} onDragEnd={reorder}>
          <SortableContext items={active.map(item => item.id)} strategy={verticalListSortingStrategy}>
            <ul aria-label="Active todos">
              {active.map(item => (
                <SortableRow key={item.id} item={item}
                  onUpdate={patch => change(current => ({
                    ...current, todos: current.todos.map(todo => todo.id === item.id ? { ...todo, ...patch } : todo),
                  }))}
                  onDelete={() => change(current => ({ ...current, todos: current.todos.filter(todo => todo.id !== item.id) }))}
                  onComplete={() => change(current => moveItem(current, "todos", item.id))}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        <section className="mx-1 mt-1 border-t" aria-labelledby="completed-heading">
          <div className="flex min-h-[42px] items-center justify-between">
            <h2 id="completed-heading" className="pl-1 text-xs italic text-muted-foreground">Completed</h2>
            <Button size="sm" variant="ghost" disabled={!state.completed.length}
              onClick={() => change(current => ({ ...current, completed: [] }))}><ListMinus /> Clear</Button>
          </div>
          <ul>
            {state.completed.map(item => (
              <li key={item.id} className="flex min-h-[42px] items-center px-2 text-muted-foreground">
                <label className="flex items-center gap-3">
                  <Checkbox className="size-[18px] rounded-[3px] border-ring" aria-label={`Restore ${item.todo}`} checked onCheckedChange={() => change(current => moveItem(current, "completed", item.id))} />
                  <span className="break-all italic">{item.todo}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      </>}
    </section>
  );
}

function moveItem(current: TodoState, source: keyof TodoState, id: TodoItem["id"]): TodoState {
  const item = current[source].find(item => item.id === id);
  if (!item) throw new Error("The todo no longer exists.");
  return source === "todos"
    ? { todos: current.todos.filter(item => item.id !== id), completed: [...current.completed, item] }
    : { todos: [...current.todos, item], completed: current.completed.filter(item => item.id !== id) };
}

function SortableRow({ item, onUpdate, onDelete, onComplete }: {
  item: TodoItem;
  onUpdate: (patch: Pick<Partial<TodoItem>, "todo" | "emojiId">) => boolean;
  onDelete: () => void;
  onComplete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const { setNodeRef, setActivatorNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id: item.id });
  const section = item.type === "section_header";

  return (
    <li ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition: transition }}
      className={`group relative flex items-center gap-3 rounded-md px-3 hover:bg-muted ${section ? "min-h-[52px]" : "min-h-[42px]"} ${isDragging ? "z-10 bg-muted shadow-sm" : ""}`}>
      {section ? <SectionEmoji id={item.emojiId} onSelect={emojiId => onUpdate({ emojiId })} /> :
        <Checkbox className="size-[18px] rounded-[3px] border-ring" aria-label={`Complete ${item.todo}`} checked={false} onCheckedChange={onComplete} />}
      {editing ? (
        <form className="min-w-0 flex-1" onSubmit={event => {
          event.preventDefault();
          const todo = new FormData(event.currentTarget).get("todo");
          if (typeof todo !== "string" || !todo.trim()) return;
          if (onUpdate({ todo })) setEditing(false);
        }}>
          <Input name="todo" aria-label={section ? "Section name" : "Todo text"} defaultValue={item.todo}
            autoFocus required onBlur={() => setEditing(false)} onKeyDown={event => {
              if (event.key === "Escape") setEditing(false);
            }} />
        </form>
      ) : section ? <h2 className="min-w-0 flex-1 break-words text-xl font-semibold md:text-2xl">{item.todo}</h2> :
        <span className="min-w-0 flex-1 break-words">{item.todo}</span>}
      <div className="flex shrink-0 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100">
        <Button size="icon-sm" variant="ghost" aria-label={section ? "Edit section" : "Edit todo"} onClick={() => setEditing(true)}><Pencil /></Button>
        <Button size="icon-sm" variant="ghost" aria-label={section ? "Delete section" : "Delete todo"} onClick={onDelete}><Trash2 /></Button>
        <Button size="icon-sm" variant="ghost" className="touch-none cursor-grab"
          ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Reorder ${item.todo}`}>
          <GripVertical />
        </Button>
      </div>
    </li>
  );
}
