import { db, type TodoItem, type TodoListRecord } from "@/lib/db";
import { reorderById } from "@/lib/reorder";
import { readLegacyTodos } from "./legacy-storage";

export const generalListId = "general";

export async function initializeTodoLists() {
  await db.transaction("rw", db.lists, async () => {
    if (await db.lists.get(generalListId)) return;

    const { todos, completed } = readLegacyTodos();
    const general: TodoListRecord = {
      id: generalListId, name: "General", position: 0, collapsed: false, items: [],
    };
    const lists = [general];
    let current = general;

    // The legacy app rendered active rows in reverse storage order.
    for (const item of [...todos].reverse()) {
      if (item.type === "section_header") {
        current = {
          id: crypto.randomUUID(), name: item.todo, position: lists.length,
          emojiId: item.emojiId ?? "card_index_dividers", collapsed: false, items: [],
        };
        lists.push(current);
      } else {
        current.items.push({ id: crypto.randomUUID(), text: item.todo, completed: false });
      }
    }
    for (const item of completed) {
      if (item.type !== "todo_list_item") throw new Error("A legacy completed entry is not a todo.");
      general.items.push({
        id: crypto.randomUUID(), text: item.todo, completed: true,
        completedFrom: { name: general.name },
      });
    }

    // General and the imported lists commit together, so General also marks a completed import.
    await db.lists.bulkAdd(lists);
  });
}

export const readTodoLists = () => db.lists.orderBy("position").toArray();

export async function createTodoList(name: string) {
  const id = crypto.randomUUID();
  await db.transaction("rw", db.lists, async () => {
    const last = await db.lists.orderBy("position").last();
    if (!last) throw new Error("Todo lists have not been initialized.");
    await db.lists.add({ id, name, position: last.position + 1, collapsed: false, items: [] });
  });
  return id;
}

export async function reorderTodoList(id: string, direction: -1 | 1) {
  await db.transaction("rw", db.lists, async () => {
    const lists = await readTodoLists();
    const index = lists.findIndex(list => list.id === id);
    if (index < 0) throw new Error("The todo list no longer exists.");
    const list = lists[index];
    const neighbor = lists[index + direction];
    if (!neighbor) return;
    [list.position, neighbor.position] = [neighbor.position, list.position];
    await db.lists.bulkPut([list, neighbor]);
  });
}

async function requireList(id: string) {
  const list = await db.lists.get(id);
  if (!list) throw new Error("The todo list no longer exists.");
  return list;
}

export async function updateTodoList(id: string, update: (list: TodoListRecord) => void) {
  await db.transaction("rw", db.lists, async () => {
    const list = await requireList(id);
    update(list);
    await db.lists.put(list);
  });
}

export function takeTodo(list: TodoListRecord, id: TodoItem["id"]) {
  const index = list.items.findIndex(item => item.id === id);
  if (index < 0) throw new Error("The todo no longer exists.");
  return list.items.splice(index, 1)[0];
}

export async function completeTodo(listId: string, id: string) {
  await updateTodoList(listId, list => {
    const item = takeTodo(list, id);
    if (item.completed) throw new Error("The todo is already completed.");
    list.items.push({ ...item, completed: true, completedFrom: { name: list.name, emojiId: list.emojiId } });
  });
}

export async function restoreTodo(id: string) {
  await db.transaction("rw", db.lists, async () => {
    const lists = await readTodoLists();
    const source = lists.find(list => list.items.some(item => item.id === id));
    if (!source) throw new Error("The todo no longer exists.");
    const item = takeTodo(source, id);
    if (!item.completed) throw new Error("The todo is already active.");

    const destination = lists.find(list => list.name === item.completedFrom.name)
      ?? await requireList(generalListId);
    const target = destination.id === source.id ? source : destination;
    target.items.unshift({ id: item.id, text: item.text, completed: false });
    await db.lists.bulkPut(target === source ? [source] : [source, target]);
  });
}

export async function clearCompletedTodos() {
  await db.transaction("rw", db.lists, async () => {
    const lists = (await readTodoLists()).filter(list => list.items.some(item => item.completed));
    for (const list of lists) list.items = list.items.filter(item => !item.completed);
    await db.lists.bulkPut(lists);
  });
}

export type TodoPlacement = "start" | "end" | { anchorId: string; after: boolean };

export function reorderActiveTodo(list: TodoListRecord, id: string, anchorId: string) {
  if (!list.items.some(item => item.id === id && !item.completed)
    || !list.items.some(item => item.id === anchorId && !item.completed)) {
    throw new Error("A reordered todo is no longer active.");
  }
  return { ...list, items: reorderById(list.items, id, anchorId) };
}

export function transferTodo(from: TodoListRecord, to: TodoListRecord, id: string, placement: TodoPlacement) {
  const source = { ...from, items: [...from.items] };
  const destination = { ...to, items: [...to.items] };
  const item = takeTodo(source, id);
  if (item.completed) throw new Error("A completed todo cannot be moved.");
  if (placement === "start") destination.items.unshift(item);
  else if (placement === "end") destination.items.push(item);
  else {
    const index = destination.items.findIndex(todo => todo.id === placement.anchorId && !todo.completed);
    if (index < 0) throw new Error("The destination todo is no longer active.");
    destination.items.splice(index + Number(placement.after), 0, item);
  }
  return [source, destination];
}

export async function moveTodo(id: string, fromId: string, toId: string, placement: TodoPlacement = "start") {
  if (fromId === toId) return;
  await db.transaction("rw", db.lists, async () => {
    const from = await requireList(fromId);
    const to = await requireList(toId);
    await db.lists.bulkPut(transferTodo(from, to, id, placement));
  });
}

export async function deleteTodoList(id: string) {
  if (id === generalListId) throw new Error("General cannot be deleted.");
  await db.transaction("rw", db.lists, async () => {
    const list = await requireList(id);
    const general = await requireList(generalListId);
    general.items = [...general.items, ...list.items];
    await db.lists.put(general);
    await db.lists.delete(id);
  });
}
