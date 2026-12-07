import Dexie, { type EntityTable } from "dexie";

export type Note = { id: string; title: string; content: string; createdAt: number };

export type TodoItem = {
  id: string;
  text: string;
  completed: boolean;
};

export type TodoListRecord = {
  id: string;
  name: string;
  position: number;
  emojiId?: string;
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
