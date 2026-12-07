"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Selection } from "@tiptap/pm/state";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NoteActions } from "./note-actions";
import { EditorToolbar } from "./editor-toolbar";
import { getNote, updateNote, type Note, type NotePatch } from "./storage";

const extensions = [
  StarterKit.configure({ heading: { levels: [1] }, horizontalRule: false, blockquote: false, strike: false, link: false, underline: false }),
  Placeholder.configure({ placeholder: "Write something..." }),
];

type LoadState = { note: Note } | { error: string };

export function NoteView({ id }: { id: string }) {
  const [result, setResult] = useState<LoadState>();

  useEffect(() => {
    let active = true;
    getNote(id).then(note => {
      if (active) setResult(note ? { note } : { error: "Note not found." });
    }).catch(error => {
      console.error(error);
      if (active) setResult({ error: "Could not load this note." });
    });
    return () => { active = false; };
  }, [id]);

  if (!result) return <p role="status">Loading note…</p>;
  if ("error" in result) return <p role="alert">{result.error} <Link href="/" className="underline">Back to Todo</Link></p>;
  return <NoteEditor note={result.note} />;
}

function NoteEditor({ note }: { note: Note }) {
  const [title, setTitle] = useState(note.title);
  const [saveError, setSaveError] = useState(false);
  const pending = useRef<NotePatch>({});
  const revision = useRef(0);

  async function save(patch: NotePatch) {
    const snapshot = { ...pending.current, ...patch };
    pending.current = snapshot;
    const version = ++revision.current;
    try {
      await updateNote(note.id, snapshot);
      if (version === revision.current) {
        pending.current = {};
        setSaveError(false);
      }
    } catch (error) {
      console.error(error);
      if (version === revision.current) setSaveError(true);
    }
  }

  const editor = useEditor({
    extensions,
    content: note.content,
    immediatelyRender: false,
    onCreate: ({ editor }) => {
      if (!matchMedia("(pointer: fine)").matches) return;
      const { doc, tr } = editor.state;
      editor.view.dispatch(tr.setSelection(Selection.atEnd(doc)));
      editor.view.focus();
    },
    editorProps: { attributes: { "aria-label": "Note content", "aria-multiline": "true", role: "textbox" } },
    onUpdate: ({ editor }) => void save({ content: editor.getHTML() }),
  });

  return (
    <article className="flex min-h-full flex-col">
      <div className="flex min-h-[83px] items-center gap-2 border-b px-2 md:px-4">
        <Input aria-label="Note title" placeholder="Untitled" value={title} className="h-12 border-0 bg-transparent px-0 text-2xl font-semibold shadow-none focus-visible:ring-0 md:text-[1.8rem] dark:bg-transparent"
          onChange={event => {
            setTitle(event.target.value);
            void save({ title: event.target.value });
          }} />
        <NoteActions id={note.id} />
      </div>
      {saveError && <div className="flex items-center gap-2">
        <p role="alert" className="text-sm text-destructive">Could not save note changes.</p>
        <Button size="sm" variant="outline" onClick={() => save({})}>Retry</Button>
      </div>}
      {editor && <EditorToolbar editor={editor} />}
      <EditorContent editor={editor} className="note-editor flex-1 px-2 pt-5 text-[1.1rem] leading-snug md:pt-8 md:pl-4 md:pr-16" />
    </article>
  );
}
