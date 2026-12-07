export function reorderById<T extends { id: string }>(items: T[], fromId: string, toId: string) {
  const from = items.findIndex(item => item.id === fromId);
  const to = items.findIndex(item => item.id === toId);
  if (from < 0 || to < 0) throw new Error("A reordered item no longer exists.");

  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
