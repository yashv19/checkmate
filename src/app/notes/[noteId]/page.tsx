import { NoteView } from "@/features/notes/note-view";

export default async function NotePage({ params }: { params: Promise<{ noteId: string }> }) {
  const { noteId } = await params;
  return <NoteView key={noteId} id={noteId} />;
}
