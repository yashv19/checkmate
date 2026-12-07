import { db, type TodoItem, type TodoListRecord } from "@/lib/db";
import { readLegacyTodos } from "./legacy-storage";

export const generalListId = "general";

export async function initializeTodoLists() {
  await db.transaction("rw", db.lists, async () => {
    if (await db.lists.get(generalListId)) return;

    const { todos, completed } = readLegacyTodos();
    const general: TodoListRecord = {
      id: generalListId, name: "General", position: 0, items: [],
    };
    const lists = [general];
    let current = general;

    // The legacy app rendered active rows in reverse storage order.
    for (const item of [...todos].reverse()) {
      if (item.type === "section_header") {
        current = {
          id: crypto.randomUUID(), name: item.todo, position: lists.length,
          emojiId: item.emojiId ?? "card_index_dividers", items: [],
        };
        lists.push(current);
      } else {
        current.items.push({ id: crypto.randomUUID(), text: item.todo, completed: false });
      }
    }
    for (const item of completed) {
      if (item.type !== "todo_list_item") throw new Error("A legacy completed entry is not a todo.");
      general.items.push({ id: crypto.randomUUID(), text: item.todo, completed: true });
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
    await db.lists.add({ id, name, position: last.position + 1, items: [] });
  });
  return id;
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

export async function moveTodo(id: string, fromId: string, toId: string) {
  if (fromId === toId) return;
  await db.transaction("rw", db.lists, async () => {
    const from = await requireList(fromId);
    const to = await requireList(toId);
    to.items.unshift(takeTodo(from, id));
    await db.lists.bulkPut([from, to]);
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
