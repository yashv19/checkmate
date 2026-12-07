import Dexie, { type EntityTable } from "dexie";

export type Note = { id: string; title: string; content: string; createdAt: number };
export type NotePatch = Partial<Pick<Note, "title" | "content">>;

const db = new Dexie("checkmate") as Dexie & {
  notes: EntityTable<Note, "id">;
  noteOrder: EntityTable<{ id: string; noteIds: string[] }, "id">;
};
db.version(1).stores({ notes: "id, title" });

db.version(2).stores({ noteOrder: "id" });

const orderKey = "sidebar";

export async function listNotes() {
  return db.transaction("r", db.notes, db.noteOrder, async () => {
    const notes = await db.notes.toArray();
    const order = await db.noteOrder.get(orderKey);
    const positions = new Map(order?.noteIds.map((id, index) => [id, index]));
    return notes.sort((a, b) =>
      (positions.get(a.id) ?? -1) - (positions.get(b.id) ?? -1) ||
      b.createdAt - a.createdAt
    );
  });
}

export async function reorderNote(fromId: string, toId: string) {
  if (fromId === toId) return;
  await db.transaction("rw", db.notes, db.noteOrder, async () => {
    const order = (await listNotes()).map(note => note.id);
    const from = order.indexOf(fromId);
    const to = order.indexOf(toId);
    if (from < 0 || to < 0) throw new Error("A reordered note no longer exists.");
    order.splice(from, 1);
    order.splice(to, 0, fromId);
    await db.noteOrder.put({ id: orderKey, noteIds: order });
  });
}
export const getNote = (id: string) => db.notes.get(id);
export async function deleteNote(id: string) {
  await db.transaction("rw", db.notes, db.noteOrder, async () => {
    await db.notes.delete(id);
    const order = await db.noteOrder.get(orderKey);
    if (order) await db.noteOrder.put({ id: orderKey, noteIds: order.noteIds.filter(noteId => noteId !== id) });
  });
}

export async function createNote() {
  const id = crypto.randomUUID();
  await db.notes.add({ id, title: "Untitled", content: "", createdAt: Date.now() });
  return id;
}

export async function updateNote(id: string, patch: NotePatch) {
  const updated = await db.notes.update(id, patch);
  if (!updated) throw new Error(`Note ${id} no longer exists.`);
}
