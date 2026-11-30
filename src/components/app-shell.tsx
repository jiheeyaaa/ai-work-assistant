'use client';

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/components/auth-provider";

const navigation = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/tasks", label: "Tasks", icon: "tasks" },
  { href: "/meetings/new", label: "New Meeting", icon: "new-meeting" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, signOut } = useAuth();
  const isLoginPage = pathname === "/login";

  useEffect(() => {
    if (loading) return;
    if (!user && !isLoginPage) router.replace("/login");
    if (user && isLoginPage) router.replace("/");
  }, [isLoginPage, loading, router, user]);

  if (isLoginPage) return <main className="auth-main">{children}</main>;
  if (loading || !user) return <main className="auth-main"><p className="muted">로그인 상태를 확인하고 있습니다.</p></main>;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><BrandIcon /></span>
          <span>AI Work Assistant</span>
        </div>
        <nav className="sidebar-nav" aria-label="주 메뉴">
          {navigation.map((item) => (
            <Link className={`nav-item${pathname === item.href ? " active" : ""}`} href={item.href} key={item.href} aria-current={pathname === item.href ? "page" : undefined}>
              <span className="nav-icon" aria-hidden="true"><NavigationIcon name={item.icon} /></span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-copy"><strong>{user.email}</strong><small>로그인됨</small></div>
          <button className="sign-out-button" type="button" onClick={() => void signOut()}>로그아웃</button>
        </div>
      </aside>
      <main className="main-content">{children}</main>
    </div>
  );
}

function BrandIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>;
}

function NavigationIcon({ name }: { name: string }) {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  if (name === "dashboard") {
    return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>;
  }
  if (name === "tasks") {
    return <svg {...common}><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" /></svg>;
  }
  return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>;
}
