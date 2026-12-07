# Checkmate

Checkmate is a browser-local todo list and rich-text notebook. It uses the Next.js App Router, TypeScript, Tailwind CSS, and shadcn/ui.

## Run locally

Use Node.js 20.9 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm run lint` and `npm run typecheck` to check changes. For a production server, run `npm run build` followed by `npm start`.

## Data and routes

The todo list lives at `/`. General and any other lists appear together. Click a list header to collapse or expand its todos. Inside each list, you can add, reorder, and complete todos. You can also move active todos between lists. To reorder with a keyboard, focus the handle, press Space, use the arrow keys, and press Space again.

The sidebar lists notes, each reachable at `/notes/<id>`. Title and rich-text edits save automatically to IndexedDB.

Use the same browser profile and origin (scheme, hostname, and port) to access existing data. Todos and notes are stored locally in the `checkmate` IndexedDB database. Each todo list is one record with an ordered array of active and completed items.

On the first visit to Todo after the upgrade, Checkmate imports `checkmate.todo-list` if present, or the older `todos` and `completed` keys. Each section becomes a list and takes the active tasks shown under it. Active tasks above the first section and previously completed tasks go to General. The original localStorage entries remain available as a backup. Later visits read the IndexedDB lists.

Deploy with a Next.js-compatible host. The previous static SPA catch-all redirect has been removed because Next.js handles routing.
