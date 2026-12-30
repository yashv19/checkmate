import Dexie, { type EntityTable } from "dexie";

export type Note = { id: string; title: string; content: string; createdAt: number };

type TodoText = { id: string; text: string };
export type CompletedTodo = TodoText & {
  completed: true;
  completedFrom: { name: string; emojiId?: string };
};
export type TodoItem = (TodoText & { completed: false }) | CompletedTodo;

export type TodoListRecord = {
  id: string;
  name: string;
  position: number;
  emojiId?: string;
  collapsed: boolean;
  items: TodoItem[];
};

export const db = new Dexie("checkmate") as Dexie & {
  notes: EntityTable<Note, "id">;
  noteOrder: EntityTable<{ id: string; noteIds: string[] }, "id">;
  lists: EntityTable<TodoListRecord, "id">;
};

db.version(1).stores({ notes: "id, title" });
db.version(2).stores({ noteOrder: "id" });
db.version(3).stores({ lists: "id, position" });
db.version(4).stores({}).upgrade(tx =>
  tx.table<TodoListRecord>("lists").toCollection().modify(list => {
    for (const item of list.items) {
      if (item.completed && !item.completedFrom) {
        item.completedFrom = { name: list.name, emojiId: list.emojiId };
      }
    }
  })
);
db.version(5).stores({}).upgrade(tx =>
  tx.table<{ collapsed?: boolean | null }>("lists").toCollection().modify(list => {
    list.collapsed ??= false;
  })
);
