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

The todo list lives at `/`. Add tasks and emoji-labeled sections, reorder either with the drag handle, and move tasks between the active and completed lists. To reorder with a keyboard, focus the handle, press Space, use the arrow keys, and press Space again.

The sidebar lists notes, each reachable at `/notes/<id>`. Title and rich-text edits save automatically to IndexedDB.

Use the same browser profile and origin (scheme, hostname, and port) to access existing data. Notes keep their original IndexedDB schema. The todo list reads the original `todos` and `completed` keys until the first successful change, which saves both lists together under `checkmate.todo-list`. Data is local to the browser.

Deploy with a Next.js-compatible host. The previous static SPA catch-all redirect has been removed because Next.js handles routing.
