import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  className?: string;
  variant?: "sidebar" | "inline";
}

export function ThemeToggle({ className, variant = "sidebar" }: Props) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isDark = mounted && theme === "dark";

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={() => setTheme(isDark ? "light" : "dark")}
        data-testid="button-theme-toggle"
        aria-label={isDark ? "Modalità chiara" : "Modalità scura"}
        className={cn(
          "flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium",
          "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors",
          className,
        )}
      >
        {isDark ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
        {isDark ? "Modalità chiara" : "Modalità scura"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      data-testid="button-theme-toggle"
      aria-label={isDark ? "Modalità chiara" : "Modalità scura"}
      className={cn(
        "inline-flex items-center justify-center w-9 h-9 rounded-md border border-input bg-background hover:bg-accent transition-colors",
        className,
      )}
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
