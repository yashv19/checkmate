"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getThemePreference, selectTheme, subscribeToTheme, type ThemePreference } from "@/lib/theme";

const options = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

const defaultTheme = (): ThemePreference => "system";

export function ThemeControl() {
  const preference = useSyncExternalStore(subscribeToTheme, getThemePreference, defaultTheme);

  return (
    <div className="mt-auto shrink-0 pt-3">
      <div role="group" aria-label="Color theme" className="flex w-fit gap-1 rounded-lg border bg-muted p-1">
        {options.map(({ value, label, Icon }) => (
          <Button key={value} type="button" size="icon" variant="ghost"
            className="text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
            aria-label={label} aria-pressed={preference === value} title={label}
            onClick={() => selectTheme(value)}>
            <Icon aria-hidden="true" />
          </Button>
        ))}
      </div>
    </div>
  );
}
