"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { GripVertical, Menu, Plus } from "lucide-react";
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent, type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ThemeControl } from "@/components/theme-control";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { reorderById } from "@/lib/reorder";
import { useOptimisticOrder } from "@/lib/use-optimistic-order";
import { NoteActions } from "./note-actions";
import { createNote, listNotes, reorderNote, type Note } from "./storage";

const minWidth = 192;
const maxWidth = 432;

function WorkspaceBrand() {
  return (
    <span className="flex select-none items-center gap-2 text-xl font-semibold md:text-base">
      <Image src="/favicon.png" alt="" width={24} height={24} unoptimized draggable={false}
        className="size-6 object-contain md:size-5" />
      Checkmate
    </span>
  );
}

const constrainNoteDrag: Modifier = ({ transform, draggingNodeRect, containerNodeRect }) => {
  if (!draggingNodeRect || !containerNodeRect) return { ...transform, x: 0 };
  const top = containerNodeRect.top - draggingNodeRect.top;
  const bottom = containerNodeRect.bottom - draggingNodeRect.bottom;
  return { ...transform, x: 0, y: Math.max(top, Math.min(bottom, transform.y)) };
};

export function Sidebar() {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [width, setWidth] = useState(256);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const desktopId = useId();
  const { items: notes, failed, pending, apply } = useOptimisticOrder(listNotes);
  const [reorderError, setReorderError] = useState("");
  const nextNoteId = useRef<string | undefined>(undefined);

  const prefetchNewNote = useCallback(() => {
    if (nextNoteId.current || !crypto.randomUUID) return;
    // Reserve the URL so Next.js can load the editor before the note is saved.
    const id = crypto.randomUUID();
    nextNoteId.current = id;
    router.prefetch(`/notes/${encodeURIComponent(id)}`, { kind: "full" });
  }, [router]);

  useEffect(() => {
    prefetchNewNote();
  }, [prefetchNewNote]);

  async function addNote() {
    setCreating(true);
    setCreateError("");
    try {
      const id = await createNote(nextNoteId.current);
      nextNoteId.current = undefined;
      router.push(`/notes/${encodeURIComponent(id)}`);
      setMobileOpen(false);
      prefetchNewNote();
    } catch (error) {
      console.error(error);
      setCreateError("Could not create a note.");
    } finally {
      setCreating(false);
    }
  }

  async function reorder({ active, over }: DragEndEvent) {
    if (!notes || !over || active.id === over.id) return;
    const from = String(active.id);
    const to = String(over.id);
    setReorderError("");
    try {
      await apply(reorderById(notes, from, to), () => reorderNote(from, to));
    } catch (error) {
      console.error(error);
      setReorderError("Could not reorder notes.");
    }
  }
  const noteListProps = {
    notes, pending, reorder, creating, addNote, createError,
    loadError: failed ? "Could not load notes." : reorderError,
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = matchMedia("(min-width: 48rem)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileOpen]);

  function resize(next: number) {
    setWidth(Math.min(maxWidth, Math.max(minWidth, next)));
  }

  return (
    <>
      <aside id={desktopId} style={{ width }} className="relative hidden min-h-0 flex-col pr-3 md:flex">
        <div className="flex h-10 shrink-0 items-center px-2">
          <WorkspaceBrand />
        </div>
        <WorkspaceNav {...noteListProps} />
        <ThemeControl />
        <div
          role="separator" aria-orientation="vertical" aria-label="Resize sidebar"
          aria-controls={desktopId} aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={width}
          tabIndex={0}
          className="absolute -right-2 inset-y-0 z-10 w-4 cursor-col-resize touch-none rounded-sm outline-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:bg-border hover:before:bg-ring focus-visible:ring-2 focus-visible:ring-ring"
          onPointerDown={event => {
            if (event.button !== 0) return;
            drag.current = { x: event.clientX, width };
            event.currentTarget.setPointerCapture(event.pointerId);
            event.preventDefault();
          }}
          onPointerMove={event => {
            if (drag.current) resize(drag.current.width + event.clientX - drag.current.x);
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={event => {
            const sizes: Record<string, number> = {
              ArrowLeft: width - 16, ArrowRight: width + 16, Home: minWidth, End: maxWidth,
            };
            const next = sizes[event.key];
            if (next === undefined) return;
            event.preventDefault();
            resize(next);
          }}
        />
      </aside>

      <header className="flex items-center gap-2 md:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button size="icon" variant="ghost" aria-label="Open navigation"><Menu /></Button>
          </SheetTrigger>
          <SheetContent side="left" aria-describedby={undefined}>
            <SheetHeader><SheetTitle className="select-none">Checkmate</SheetTitle></SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <WorkspaceNav {...noteListProps} onNavigate={() => setMobileOpen(false)} />
              <ThemeControl />
            </div>
          </SheetContent>
        </Sheet>
        <WorkspaceBrand />
      </header>
    </>
  );
}

function WorkspaceNav({ notes, loadError, pending, reorder, creating, addNote, createError, onNavigate }: {
  notes?: Note[];
  loadError?: string;
  pending: boolean;
  reorder: (event: DragEndEvent) => void;
  creating: boolean;
  addNote: () => Promise<void>;
  createError: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: { y: 10 } } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  return (
    <nav aria-label="Workspace" className="flex min-h-0 flex-col gap-2">
      <Button asChild variant={pathname === "/" ? "secondary" : "ghost"} className="h-10 text-lg font-semibold text-blue-700 hover:bg-blue-50 hover:text-blue-800 aria-[current=page]:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950 dark:hover:text-blue-200 dark:aria-[current=page]:bg-blue-950">
        <Link href="/" aria-current={pathname === "/" ? "page" : undefined} onNavigate={onNavigate}>Todo</Link>
      </Button>
      <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t pt-3">
        <h2 className="px-2 text-sm font-medium">Notes</h2>
        <Button variant="outline" size="sm" disabled={creating} onClick={addNote}><Plus /> New Note</Button>
      </div>
      {(loadError || createError) && <p role="alert" className="text-sm text-destructive">{loadError || createError}</p>}
      {notes && (
        <DndContext id={dndId} collisionDetection={closestCenter} sensors={sensors}
          modifiers={[constrainNoteDrag]} onDragEnd={reorder}>
          <SortableContext items={notes.map(note => note.id)} strategy={verticalListSortingStrategy}>
            <ul aria-label="Notes" className="overflow-x-hidden overflow-y-auto">
              {notes.map(note => (
                <SortableNote key={note.id} note={note} disabled={pending} pathname={pathname} onNavigate={onNavigate} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </nav>
  );
}

function SortableNote({ note, disabled, pathname, onNavigate }: { note: Note; disabled: boolean; pathname: string | null; onNavigate?: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: note.id, disabled });
  const href = `/notes/${encodeURIComponent(note.id)}`;
  const current = pathname === href;
  const title = note.title || "Untitled";

  return (
    <li ref={setNodeRef} style={{ transform: disabled ? undefined : CSS.Translate.toString(transform),
      transition: disabled ? "none" : transition }}
      className={`group relative flex min-w-0 items-center rounded-md ${current ? "bg-accent text-accent-foreground" : "hover:bg-accent"} ${isDragging ? "z-10 bg-accent" : ""}`}>
      <Button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" variant="ghost" size="icon-sm"
        className="touch-none cursor-grab row-quick-actions"
        aria-label={`Reorder ${title}`}>
        <GripVertical />
      </Button>
      <Link href={href} prefetch={true} aria-current={current ? "page" : undefined} onNavigate={onNavigate}
        className="min-w-0 flex-1 truncate rounded-md py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        {title}
      </Link>
      <NoteActions id={note.id} label={`Actions for ${title}`}
        className="row-quick-actions" />
    </li>
  );
}
