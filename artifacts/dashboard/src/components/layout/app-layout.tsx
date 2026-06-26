import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { LayoutDashboard, KeyRound, FileCode2, Users, Activity, Settings, LogOut, Loader2, Menu } from "lucide-react";
import { useLogout } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

function avatarUrl(discordId: string, hash: string | null | undefined): string | null {
  if (!hash) return null;
  return `https://cdn.discordapp.com/avatars/${discordId}/${hash}.png`;
}

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
  { icon: KeyRound, label: "Keys", href: "/keys" },
  { icon: FileCode2, label: "Scripts", href: "/scripts" },
  { icon: Users, label: "Users", href: "/users" },
  { icon: Activity, label: "Audit Logs", href: "/logs" },
  { icon: Settings, label: "Settings", href: "/settings" },
];

function NavLink({ href, icon: Icon, label, active, onClick }: { href: string; icon: React.ElementType; label: string; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
        active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"
      }`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {label}
    </Link>
  );
}

function UserCard({ user, onLogout }: { user: any; onLogout: () => void }) {
  const src = avatarUrl(user.discordId, user.avatar);
  return (
    <div className="p-4 border-t border-border">
      <div className="flex items-center gap-3 mb-4">
        <div className="h-10 w-10 rounded-full bg-accent flex items-center justify-center overflow-hidden border border-border shrink-0">
          {src ? (
            <img src={src} alt={user.username} className="h-full w-full object-cover" />
          ) : (
            <span className="text-sm font-bold uppercase">{user.username.substring(0, 2)}</span>
          )}
        </div>
        <div className="flex-1 overflow-hidden">
          <div className="text-sm font-medium truncate">{user.username}</div>
          <div className="text-xs text-muted-foreground capitalize">{user.role}</div>
        </div>
      </div>
      <Button variant="outline" className="w-full justify-start text-muted-foreground" onClick={onLogout}>
        <LogOut className="h-4 w-4 mr-2" />
        Sign Out
      </Button>
    </div>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isError } = useAuth();
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const logout = useLogout();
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

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        queryClient.clear();
        setLocation("/");
      },
    });
  };

  const sidebarContent = (
    <>
      <div className="h-16 flex items-center px-6 border-b border-border shrink-0">
        <div className="flex items-center gap-2 text-primary font-bold text-xl tracking-tight">
          <KeyRound className="h-6 w-6" />
          KeyAuth
        </div>
      </div>
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.href}
            href={item.href}
            icon={item.icon}
            label={item.label}
            active={location === item.href || location.startsWith(`${item.href}/`)}
            onClick={() => setMobileOpen(false)}
          />
        ))}
      </nav>
      <UserCard user={user} onLogout={handleLogout} />
    </>
  );

  return (
    <div className="min-h-[100dvh] flex bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="w-64 border-r border-border bg-card flex-col hidden md:flex">
        {sidebarContent}
      </aside>

      {/* Mobile header + drawer */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 h-14 border-b border-border bg-card flex items-center px-4 gap-3">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0 bg-card flex flex-col">
            {sidebarContent}
          </SheetContent>
        </Sheet>
        <div className="flex items-center gap-2 text-primary font-bold text-lg">
          <KeyRound className="h-5 w-5" />
          KeyAuth
        </div>
      </div>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-y-auto">
        <div className="flex-1 p-6 md:p-8 pt-20 md:pt-6">
          {children}
        </div>
      </main>
    </div>
  );
}
