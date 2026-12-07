"use client";

import { useEffect, useRef, useState } from "react";
import data from "@emoji-mart/data";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type EmojiSelection = { id: string };

function EmojiPicker({ onSelect }: { onSelect: (emoji: EmojiSelection) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const select = useRef(onSelect);

  useEffect(() => { select.current = onSelect; }, [onSelect]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let active = true;
    import("emoji-mart").then(({ Picker }) => {
      if (!active) return;
      const picker = new Picker({
        data, theme: "light", skinTonePosition: "none",
        onEmojiSelect: (emoji: EmojiSelection) => select.current(emoji),
      });
      element.append(picker as unknown as HTMLElement);
    }).catch(error => {
      console.error(error);
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      element.replaceChildren();
    };
  }, []);

  return <div ref={host}>{failed && <p role="alert">Could not load the emoji picker.</p>}</div>;
}

export function SectionEmoji({ id = "card_index_dividers", onSelect }: { id?: string; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let active = true;
    import("emoji-mart").then(async ({ init }) => {
      await init({ data });
      if (!active) return;
      const emoji = document.createElement("em-emoji");
      emoji.setAttribute("id", id);
      emoji.setAttribute("size", "1.25rem");
      element.replaceChildren(emoji);
    }).catch(console.error);
    return () => { active = false; };
  }, [id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="-ml-1.5" aria-label="Change section emoji">
          <span ref={host} aria-hidden="true">🗂️</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] overflow-auto border-0 p-0">
        <EmojiPicker onSelect={emoji => {
          onSelect(emoji.id);
          setOpen(false);
        }} />
      </PopoverContent>
    </Popover>
  );
}
