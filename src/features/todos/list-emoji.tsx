"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import emojiData, { type EmojiMartData } from "@emoji-mart/data";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getResolvedTheme, subscribeToTheme } from "@/lib/theme";

type EmojiSelection = { id: string };
const data = emojiData as unknown as EmojiMartData;
const defaultTheme = () => "light" as const;

function EmojiPicker({ onSelect }: { onSelect: (emoji: EmojiSelection) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const select = useRef(onSelect);
  const theme = useSyncExternalStore(subscribeToTheme, getResolvedTheme, defaultTheme);

  useEffect(() => { select.current = onSelect; }, [onSelect]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let active = true;
    import("emoji-mart").then(({ Picker }) => {
      if (!active) return;
      const picker = new Picker({
        data, theme, skinTonePosition: "none",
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
  }, [theme]);

  return <div ref={host}>{failed && <p role="alert">Could not load the emoji picker.</p>}</div>;
}

export function ListEmojiIcon({ id = "card_index_dividers" }: { id?: string }) {
  const emoji = data.emojis[data.aliases[id] ?? id]?.skins[0]?.native;
  return <span aria-hidden="true">{emoji ?? "☑️"}</span>;
}

export function ListEmoji({ id, onSelect }: { id?: string; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Change list emoji">
          <span className="text-2xl md:text-3xl"><ListEmojiIcon id={id} /></span>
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
