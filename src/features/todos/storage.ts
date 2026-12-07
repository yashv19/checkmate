export type TodoItem = {
  id: number | string;
  type: "todo_list_item" | "section_header";
  todo: string;
  emojiId?: string;
};

export type TodoState = { todos: TodoItem[]; completed: TodoItem[] };

const storageKey = "checkmate.todo-list";

function parseItems(value: unknown, name: string): TodoItem[] {
  if (!Array.isArray(value) || value.some(item =>
    !item || (typeof item.id !== "number" && typeof item.id !== "string") ||
    typeof item.todo !== "string" ||
    (item.type !== "todo_list_item" && item.type !== "section_header") ||
    (item.emojiId !== undefined && typeof item.emojiId !== "string")
  )) {
    throw new Error(`Invalid saved ${name}.`);
  }
  return value;
}

export function readTodos(): TodoState {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) {
    const data = JSON.parse(saved);
    if (!data || typeof data !== "object") throw new Error("Invalid saved todo list.");
    return {
      todos: parseItems(data.todos, "todos"),
      completed: parseItems(data.completed, "completed todos"),
    };
  }

  const todos = localStorage.getItem("todos");
  const completed = localStorage.getItem("completed");
  return {
    todos: todos === null ? [] : parseItems(JSON.parse(todos), "todos"),
    completed: completed === null ? [] : parseItems(JSON.parse(completed), "completed todos"),
  };
}

export function writeTodos(state: TodoState) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}
