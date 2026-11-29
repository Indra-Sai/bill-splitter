"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Admin = { name: string; email: string };

export default function AuthNav() {
  const path = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<Admin | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await fetch("/api/auth/me", { cache: "no-store" });
      const j = await r.json();
      if (live) setAdmin(j.admin);
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [path]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAdmin(null);
    router.push("/");
  }

  const link = (href: string, label: string) => (
    <Link href={href} className="navlink" data-active={path === href}>{label}</Link>
  );
  const shown = admin?.name || admin?.email || "";

  return (
    <nav className="flex min-w-0 flex-1 items-center gap-1 sm:gap-3">
      <Link href="/" className="mr-2 flex items-center gap-2 font-bold tracking-tight">
        <span className="avatar !h-8 !w-8 !text-sm">₹</span>
        <span className="hidden sm:inline">Bill Splitter</span>
      </Link>
      {admin !== undefined && (
        <>
          {link("/", "New split")}
          {admin ? link("/dashboard", "My splits") : null}
          <span className="flex-1" />
          {admin ? (
            <>
              <span className="hidden items-center gap-2 text-sm md:flex" title={admin.email}>
                <span className="avatar !h-7 !w-7 !text-xs">{shown.slice(0, 1).toUpperCase()}</span>
                <span className="max-w-[10rem] truncate muted">{shown}</span>
              </span>
              <button onClick={logout} className="navlink">Sign out</button>
            </>
          ) : (
            <Link href="/login" className="btn !px-4 !py-1.5 text-sm">Admin sign in</Link>
          )}
        </>
      )}
    </nav>
  );
}
