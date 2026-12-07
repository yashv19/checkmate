import { useEditorState, type Editor } from "@tiptap/react";
import { Bold, Braces, Code, Heading1, Italic, List, ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";

const controls = [
  { name: "Heading", icon: Heading1, active: (editor: Editor) => editor.isActive("heading", { level: 1 }), command: (editor: Editor) => editor.commands.toggleHeading({ level: 1 }) },
  { name: "Bulleted list", icon: List, active: (editor: Editor) => editor.isActive("bulletList"), command: (editor: Editor) => editor.commands.toggleBulletList() },
  { name: "Numbered list", icon: ListOrdered, active: (editor: Editor) => editor.isActive("orderedList"), command: (editor: Editor) => editor.commands.toggleOrderedList() },
  { name: "Code block", icon: Braces, active: (editor: Editor) => editor.isActive("codeBlock"), command: (editor: Editor) => editor.commands.toggleCodeBlock() },
  { name: "Bold", icon: Bold, active: (editor: Editor) => editor.isActive("bold"), command: (editor: Editor) => editor.commands.toggleBold() },
  { name: "Italic", icon: Italic, active: (editor: Editor) => editor.isActive("italic"), command: (editor: Editor) => editor.commands.toggleItalic() },
  { name: "Inline code", icon: Code, active: (editor: Editor) => editor.isActive("code"), command: (editor: Editor) => editor.commands.toggleCode() },
];

export function EditorToolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({ editor, selector: ({ editor }) => controls.map(control => control.active(editor)) });
  return (
    <div role="group" aria-label="Formatting" className="sticky top-0 z-10 flex flex-wrap gap-0.5 rounded-lg bg-background py-1 md:fixed md:top-1/2 md:right-8 md:-translate-y-1/2 md:flex-col md:gap-1.5 md:p-1 md:shadow-lg">
      {controls.map(({ name, icon: Icon, command }, index) => (
        <Button key={name} type="button" size="icon-sm" variant={active[index] ? "secondary" : "ghost"}
          aria-pressed={active[index]} aria-label={name} title={name} onClick={() => {
            if (command(editor)) editor.view.focus();
          }}>
          <Icon />
        </Button>
      ))}
    </div>
  );
}
