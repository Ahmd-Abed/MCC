"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ variant = "light" }: { variant?: "light" | "dark" }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("mcc-theme", next ? "dark" : "light");
    } catch {}
    setDark(next);
  };

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className={
        variant === "dark"
          ? "flex size-9 items-center justify-center rounded-lg border border-slate-600/60 text-slate-300 transition hover:border-gold hover:text-gold-bright"
          : "flex size-9 items-center justify-center rounded-lg border border-line bg-white text-slate-600 transition hover:border-gold hover:text-gold-deep"
      }
    >
      {dark ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
    </button>
  );
}
