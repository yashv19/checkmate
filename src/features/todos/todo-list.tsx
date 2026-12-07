"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, pointerWithin, PointerSensor, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRightLeft, GripVertical, ListMinus, Pencil, Trash2 } from "lucide-react";
import type { TodoItem, TodoListRecord } from "@/lib/db";
import { useOptimisticOrder } from "@/lib/use-optimistic-order";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ListEmojiIcon } from "./list-emoji";
import { NewListControl, TodoListPanel, listName } from "./list-controls";
import {
  clearCompletedTodos, completeTodo, generalListId, initializeTodoLists, moveTodo, readTodoLists,
  reorderActiveTodo, restoreTodo, takeTodo, transferTodo, updateTodoList,
} from "./storage";

function isKeyboardTarget(data: Record<string, unknown> | undefined) {
  return data?.kind === "todo" || data?.keyboardTarget === true;
}

const keyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  if (event.code !== "ArrowUp" && event.code !== "ArrowDown") return;
  event.preventDefault();
  const { active, over, collisionRect, droppableContainers, droppableRects } = context;
  if (!active || !collisionRect) return;

  const targets = droppableContainers.getEnabled().flatMap(container => {
    const rect = droppableRects.get(container.id);
    return rect && isKeyboardTarget(container.data.current) ? [{ id: container.id, rect }] : [];
  }).sort((a, b) => a.rect.top - b.rect.top);
  const index = targets.findIndex(target => target.id === (over?.id ?? active.id));
  const next = index >= 0 ? targets[index + (event.code === "ArrowUp" ? -1 : 1)] : undefined;
  if (!next) return;

  return {
    x: next.rect.left + (next.rect.width - collisionRect.width) / 2,
    y: next.rect.top + (next.rect.height - collisionRect.height) / 2,
  };
};

const todoCollision: CollisionDetection = args => {
  if (!args.pointerCoordinates) {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(container => isKeyboardTarget(container.data.current)),
    });
  }

  const hits = pointerWithin(args);
  const row = hits.find(hit => hit.data?.droppableContainer.data.current?.kind === "todo");
  return row ? [row] : hits;
};

type Placement = "end" | { anchorId: string; after: boolean };
type IncomingTodo = { listId: string; placement: Placement; height: number };

function incomingTodo({ active, over, activatorEvent }: Pick<DragEndEvent, "active" | "over" | "activatorEvent">): IncomingTodo | undefined {
  const listId = over?.data.current?.listId;
  if (!over || typeof listId !== "string" || listId === active.data.current?.listId) return;

  const translated = active.rect.current.translated;
  const after = !(activatorEvent instanceof KeyboardEvent) && !!translated
    && translated.top + translated.height / 2 > over.rect.top + over.rect.height / 2;
  return {
    listId,
    placement: over.data.current?.kind === "todo" ? { anchorId: String(over.id), after } : "end",
    height: active.rect.current.initial?.height ?? 42,
  };
}

export function TodoList() {
  const [initialized, setInitialized] = useState(false);
  const [migrationError, setMigrationError] = useState(false);
  const [attempt, setAttempt] = useState(0);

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

  const { items: lists, failed, pending, apply } = useOptimisticOrder(readTodoLists, initialized);

  if (migrationError) return (
    <div className="space-y-2">
      <p role="alert" className="text-destructive">Could not initialize todo lists. Existing saved data was preserved.</p>
      <Button variant="outline" onClick={() => { setMigrationError(false); setAttempt(count => count + 1); }}>Retry</Button>
    </div>
  );
  if (failed) return <p role="alert">Could not load todo lists.</p>;
  if (!lists) return <p role="status">Loading todos…</p>;

  if (!lists.some(list => list.id === generalListId)) return <p role="alert">General is missing from the todo lists.</p>;

  return <TodoLists lists={lists} pending={pending} apply={apply} />;
}

function TodoLists({ lists, pending, apply }: {
  lists: TodoListRecord[];
  pending: boolean;
  apply: (lists: TodoListRecord[], persist: () => Promise<void>) => Promise<void>;
}) {
  const dndId = useId();
  const [error, setError] = useState("");
  const [dragged, setDragged] = useState<TodoItem>();
  const [incoming, setIncoming] = useState<IncomingTodo>();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }));

  function preview(event: Parameters<typeof incomingTodo>[0]) {
    const next = incomingTodo(event);
    setIncoming(previous => {
      if (previous?.listId === next?.listId && previous?.height === next?.height) {
        const before = previous?.placement;
        const after = next?.placement;
        if (before === after || (before && after && before !== "end" && after !== "end"
          && before.anchorId === after.anchorId && before.after === after.after)) return previous;
      }
      return next;
    });
  }

  function finishDrag() {
    setDragged(undefined);
    setIncoming(undefined);
  }

  async function drop(event: DragEndEvent) {
    finishDrag();
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromId = active.data.current?.listId;
    const toId = over.data.current?.listId;
    if (typeof fromId !== "string" || typeof toId !== "string") return;

    setError("");
    try {
      const itemId = String(active.id);
      const source = lists.find(list => list.id === fromId);
      if (!source) throw new Error("The source list no longer exists.");
      const destination = incomingTodo(event);
      if (destination) {
        const target = lists.find(list => list.id === destination.listId);
        if (!target) throw new Error("The destination list no longer exists.");
        const [nextSource, nextTarget] = transferTodo(source, target, itemId, destination.placement);
        const next = lists.map(list => list.id === fromId ? nextSource : list.id === target.id ? nextTarget : list);
        await apply(next, () => moveTodo(itemId, fromId, target.id, destination.placement));
      } else if (over.data.current?.kind === "todo") {
        const anchorId = String(over.id);
        const nextList = reorderActiveTodo(source, itemId, anchorId);
        const next = lists.map(list => list.id === fromId ? nextList : list);
        await apply(next, () => updateTodoList(fromId, list => {
          list.items = reorderActiveTodo(list, itemId, anchorId).items;
        }));
      }
    } catch (error) {
      console.error(error);
      setError("Could not reorder the todo.");
    }
  }

  return (
    <section className="mx-auto max-w-[60rem] md:w-[90%]">
      <NewListControl />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DndContext id={dndId} collisionDetection={todoCollision} sensors={sensors}
        onDragStart={({ active }) => {
          setDragged(lists.find(list => list.id === active.data.current?.listId)
            ?.items.find(item => item.id === active.id));
        }}
        onDragMove={preview} onDragOver={preview} onDragCancel={finishDrag} onDragEnd={drop}>
        <ul aria-label="Todo lists" className="space-y-4">
          {lists.map((list, index) => (
            <TodoListPanel key={list.id} list={list} canMoveUp={index > 0} canMoveDown={index < lists.length - 1}>
              {expanded => <ListItems list={list} lists={lists} expanded={expanded} pending={pending}
                incoming={incoming?.listId === list.id ? incoming : undefined} />}
            </TodoListPanel>
          ))}
        </ul>
        {typeof document !== "undefined" && createPortal(
          <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
            {dragged && (
              <div aria-hidden="true" data-todo-drag-preview
                className="pointer-events-none flex min-h-[42px] items-center gap-3 rounded-md bg-muted px-3 shadow-sm">
                <span className="size-[18px] shrink-0 rounded-[3px] border border-ring" />
                <span className="min-w-0 flex-1 break-words">{dragged.text}</span>
                <GripVertical className="mx-2 size-4 shrink-0" />
              </div>
            )}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <CompletedTodos lists={lists} />
    </section>
  );
}

function ListItems({ list, lists, expanded, pending, incoming }: {
  list: TodoListRecord;
  lists: TodoListRecord[];
  expanded: boolean;
  pending: boolean;
  incoming?: IncomingTodo;
}) {
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const active = list.items.filter(item => !item.completed);
  const destinations = lists.filter(other => other.id !== list.id);
  const placement = incoming?.placement;
  const anchorIndex = placement && placement !== "end"
    ? active.findIndex(item => item.id === placement.anchorId) : -1;
  const gapIndex = anchorIndex >= 0 && placement && placement !== "end"
    ? anchorIndex + Number(placement.after) : active.length;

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

  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <form onSubmit={add} className="flex min-h-[42px] items-center gap-3 rounded-md px-3">
        <Checkbox disabled aria-hidden="true" className="size-[18px] rounded-[3px] border-ring opacity-60" />
        <Input className="h-9 flex-1 rounded-none border-0 border-b bg-transparent px-0 shadow-none focus-visible:border-input focus-visible:ring-0 dark:bg-transparent" aria-label="New todo" placeholder="I have to..." value={draft} onChange={event => setDraft(event.target.value)} />
        <Button type="submit" size="sm" className="md:sr-only md:focus:not-sr-only" disabled={!draft.trim() || adding}>Add</Button>
      </form>
      <SortableContext items={active.map(item => item.id)} strategy={verticalListSortingStrategy}>
        <ul aria-label="Active todos" style={{ paddingBottom: incoming?.height }}>
          {active.map((item, index) => (
            <SortableRow key={item.id} item={item} listId={list.id} disabled={!expanded}
              pending={pending}
              gapOffset={index >= gapIndex ? incoming?.height : undefined}
              onUpdate={text => change(current => {
                const todo = current.items.find(todo => todo.id === item.id);
                if (!todo) throw new Error("The todo no longer exists.");
                todo.text = text;
              })}
              onDelete={() => change(current => { takeTodo(current, item.id); })}
              onComplete={() => save(() => completeTodo(list.id, item.id))}>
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
    </>
  );
}

function CompletedTodos({ lists }: { lists: TodoListRecord[] }) {
  const headingId = useId();
  const [error, setError] = useState("");
  const completed = lists.flatMap(list => list.items.filter(item => item.completed));

  async function save(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (error) {
      console.error(error);
      setError("Could not update completed todos.");
    }
  }

  return (
    <section className="mx-1 mt-4 border-t" aria-labelledby={headingId}>
      <div className="flex min-h-[42px] items-center justify-between">
        <h2 id={headingId} className="pl-1 text-xs italic text-muted-foreground">Completed</h2>
        <Button size="sm" variant="ghost" disabled={!completed.length}
          onClick={() => save(clearCompletedTodos)}><ListMinus /> Clear</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul>
        {completed.map(item => (
          <li key={item.id} className="flex min-h-[42px] flex-wrap items-center gap-x-3 gap-y-1 px-2 text-muted-foreground">
            <label className="flex min-w-0 items-center gap-3">
              <Checkbox className="size-[18px] rounded-[3px] border-ring" aria-label={`Restore ${item.text}`} checked
                onCheckedChange={() => save(() => restoreTodo(item.id))} />
              <span className="break-words italic">{item.text}</span>
            </label>
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
              <ListEmojiIcon id={item.completedFrom.emojiId} />
              <span className="truncate">{listName(item.completedFrom)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SortableRow({ item, listId, disabled, pending, gapOffset, onUpdate, onDelete, onComplete, children }: {
  item: TodoItem;
  listId: string;
  disabled: boolean;
  pending: boolean;
  gapOffset?: number;
  onUpdate: (text: string) => Promise<boolean>;
  onDelete: () => void;
  onComplete: () => void;
  children?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const { setNodeRef, setActivatorNodeRef, transform, transition, isDragging, attributes, listeners } =
    useSortable({ id: item.id, disabled: { draggable: disabled || pending, droppable: disabled }, data: { listId, kind: "todo" } });

  return (
    <li ref={setNodeRef}
      style={{ transform: pending ? undefined : gapOffset ? `translateY(${gapOffset}px)` : CSS.Transform.toString(transform),
        transition: pending ? "none" : transition }}
      className={`group relative flex min-h-[42px] items-center gap-3 rounded-md px-3 transition-transform hover:bg-muted motion-reduce:transition-none ${isDragging ? "opacity-0" : ""}`}>
      <Checkbox className="size-[18px] rounded-[3px] border-ring"
        aria-label={`Complete ${item.text}`} checked={false} onCheckedChange={onComplete} />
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
      <div className="flex shrink-0 row-quick-actions">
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
