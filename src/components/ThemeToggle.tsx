"use client";

export default function ThemeToggle() {
  function toggle() {
    const el = document.documentElement;
    const dark = el.dataset.theme
      ? el.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    const next = dark ? "light" : "dark";
    el.dataset.theme = next;
    localStorage.setItem("theme", next);
  }
  return (
    <button
      onClick={toggle}
      aria-label="Toggle light/dark mode"
      title="Toggle light/dark mode"
      className="btn2 shrink-0 !rounded-full !px-3 !py-1.5 text-lg leading-none"
    >
      ◐
    </button>
  );
}
