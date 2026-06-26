import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, KeyRound, FileCode2, Users, Activity, Settings, LogOut, Loader2, Menu, X } from "lucide-react";
import { useLogout } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
  { icon: KeyRound, label: "Keys", href: "/keys" },
  { icon: FileCode2, label: "Scripts", href: "/scripts" },
  { icon: Users, label: "Users", href: "/users" },
  { icon: Activity, label: "Audit Logs", href: "/logs" },
  { icon: Settings, label: "Settings", href: "/settings" },
];

function UserAvatar({ avatar, discordId, username }: { avatar: string | null; discordId: string; username: string }) {
  const src = avatar
    ? avatar.startsWith("http")
      ? avatar
      : `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.png`
    : null;

  return (
    <div className="h-10 w-10 rounded-full bg-accent flex items-center justify-center overflow-hidden border border-border flex-shrink-0">
      {src ? (
        <img src={src} alt={username} className="h-full w-full object-cover" />
      ) : (
        <span className="text-sm font-bold uppercase">{username.substring(0, 2)}</span>
      )}
    </div>
  );
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const logout = useLogout();

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        queryClient.clear();
        setLocation("/");
      }
    });
  };

  return (
    <>
      <div className="h-16 flex items-center justify-between px-6 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2 text-primary font-bold text-xl tracking-tight">
          <KeyRound className="h-6 w-6" />
          KeyAuth
        </div>
        {onClose && (
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground md:hidden">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location === item.href || location.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
            >
              <item.icon className="h-5 w-5 flex-shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="p-4 border-t border-border flex-shrink-0">
          <div className="flex items-center gap-3 mb-4">
            <UserAvatar avatar={user.avatar} discordId={user.discordId} username={user.username} />
            <div className="flex-1 overflow-hidden">
              <div className="text-sm font-medium truncate">{user.username}</div>
              <div className="text-xs text-muted-foreground capitalize">{user.role}</div>
            </div>
          </div>
          <Button variant="outline" className="w-full justify-start text-muted-foreground" onClick={handleLogout}>
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      )}
    </>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isError } = useAuth();
  const [, setLocation] = useLocation();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !user) {
    if (location !== "/") setLocation("/");
    return null;
  }

  return (
    <div className="min-h-[100dvh] flex bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="w-64 border-r border-border bg-card flex-col hidden md:flex flex-shrink-0">
        <SidebarContent />
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-64 bg-card border-r border-border flex flex-col z-50">
            <SidebarContent onClose={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-y-auto">
        {/* Mobile header */}
        <div className="h-14 border-b border-border flex items-center px-4 gap-3 md:hidden flex-shrink-0">
          <button onClick={() => setMobileOpen(true)} className="text-muted-foreground hover:text-foreground">
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 text-primary font-bold text-lg tracking-tight">
            <KeyRound className="h-5 w-5" />
            KeyAuth
          </div>
        </div>

        <div className="flex-1 p-4 md:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
