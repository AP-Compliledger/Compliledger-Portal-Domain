
import React, { useState, useEffect } from 'react';
import Logo from './Logo';
import { Button } from '@/components/ui/button';
import { Sun, Moon } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Link, useLocation } from 'react-router-dom';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { usePeraWallet } from '@/hooks/usePeraWallet';
import { usePrivy } from '@privy-io/react-auth';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const HIDE_AUTH = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_HIDE_AUTH ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
})();
const AUTH_OPTIONAL = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_AUTH_OPTIONAL ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
})();
const SHOW_AUTH_CTA = !HIDE_AUTH || AUTH_OPTIONAL;

const Header = () => {
  const { ready: pReady, authenticated: pAuthed, user: pUser, login: pLogin, logout: pLogout } = (usePrivy() as any);
  const [isDarkMode, setIsDarkMode] = useState(false); // Default to light mode
  const [authUser, setAuthUser] = useState<null | {
    wallet_address: string;
    full_name: string;
    email: string;
    company?: string;
    role?: string;
  }>(null);
  const location = useLocation();
  const { disconnect } = usePeraWallet();

  // Initialize theme from localStorage or prefers-color-scheme
  useEffect(() => {
    try {
      const saved = localStorage.getItem('theme_mode_v1');
      if (saved === 'dark') setIsDarkMode(true);
      else if (saved === 'light') setIsDarkMode(false);
      else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) setIsDarkMode(true);
    } catch {}
  }, []);

  useEffect(() => {
    // Apply the theme to the document when it changes
    if (isDarkMode) {
      document.documentElement.classList.remove('light-mode');
      document.documentElement.classList.add('dark-mode');
      try { localStorage.setItem('theme_mode_v1', 'dark'); } catch {}
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.documentElement.classList.add('light-mode');
      try { localStorage.setItem('theme_mode_v1', 'light'); } catch {}
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  // Load auth profile from localStorage
  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem('auth_user_v1');
        setAuthUser(raw ? JSON.parse(raw) : null);
      } catch {
        setAuthUser(null);
      }
    };
    load();
    const onAuth = () => load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'auth_user_v1') load();
    };
    window.addEventListener('auth:change', onAuth as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('auth:change', onAuth as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const initials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    const first = parts[0]?.[0] || '';
    const last = parts[1]?.[0] || '';
    return (first + last || first || 'U').toUpperCase();
  };
  const shortEmail = (email?: string) => {
    if (!email) return '';
    if (email.length <= 22) return email;
    const [user, domain] = email.split('@');
    const u = user.length > 10 ? user.slice(0, 10) + '…' : user;
    return `${u}@${domain}`;
  };

  // Dynamic navbar styles based on theme toggle
  const navStyle: React.CSSProperties = isDarkMode
    ? {
        backgroundColor: 'rgba(20, 20, 20, 0.8)',
        borderBottomColor: 'rgb(56, 56, 56)',
        borderTopColor: 'rgb(56, 56, 56)',
        borderLeftColor: 'rgb(56, 56, 56)',
        borderRightColor: 'rgb(56, 56, 56)',
        color: 'rgb(242, 242, 242)'
      }
    : {
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        borderBottomColor: 'rgb(220, 220, 220)',
        borderTopColor: 'rgb(220, 220, 220)',
        borderLeftColor: 'rgb(220, 220, 220)',
        borderRightColor: 'rgb(220, 220, 220)',
        color: 'rgb(20, 20, 20)'
      };

  return (
    <div className="sticky top-0 z-50 px-3 border safe-px" style={navStyle}>
      <header role="banner" className="w-full max-w-7xl mx-auto py-2 px-4 md:px-6 flex items-center justify-between">
        <div className="p-1">
          <Logo />
        </div>

        {/* Mobile controls on right (md:hidden) */}
        <div className="flex md:hidden items-center gap-2">
          {/* Theme toggle (compact) */}
          <button
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-muted/50"
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {/* User dropdown on mobile */}
          {SHOW_AUTH_CTA && pAuthed && (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted/50">
                <Avatar className="h-7 w-7">
                  <AvatarFallback>{initials((authUser?.full_name || (pUser?.email?.address || pUser?.email || 'U').split('@')[0]))}</AvatarFallback>
                </Avatar>
                <div className="text-[11px] leading-tight max-w-[40vw] truncate">
                  {authUser?.full_name || ((pUser?.email?.address || pUser?.email || '') as string).split('@')[0] || 'User'}
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-40">
                <DropdownMenuItem
                  onClick={async () => {
                    try { await pLogout(); } catch {}
                    try { localStorage.removeItem('auth_user_v1'); window.dispatchEvent(new CustomEvent('auth:change')); } catch {}
                    try { await disconnect(); } catch {}
                    try { toast.success('Signed out'); } catch {}
                  }}
                >
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {SHOW_AUTH_CTA && authUser && !pAuthed && (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted/50">
                <Avatar className="h-7 w-7">
                  <AvatarFallback>{initials(authUser.full_name)}</AvatarFallback>
                </Avatar>
                <div className="text-[11px] leading-tight max-w-[40vw] truncate">
                  {authUser.full_name}
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-40">
                <DropdownMenuItem
                  onClick={async () => {
                    try { localStorage.removeItem('auth_user_v1'); window.dispatchEvent(new CustomEvent('auth:change')); } catch {}
                    try { await disconnect(); } catch {}
                    try { toast.success('Signed out'); } catch {}
                  }}
                >
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {/* Primary navigation */}
        <nav className="hidden md:flex items-center gap-2 text-sm">
          {[
            { to: '/compli', label: 'Home' },
            { to: '/company', label: 'CompliPortal' },
            { to: '/auditor', label: 'AuditorPortal' },
          ].map((item) => {
            const isActive = location.pathname === item.to || (item.to === '/compli' && location.pathname === '/');
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`px-3 py-1.5 rounded-md transition-colors text-inherit ${
                  isActive
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right controls */}
        <div className="hidden md:flex items-center gap-3">
          {/* Theme toggle for desktop */}
          <div className="flex items-center gap-2 rounded-full px-2 py-1" aria-label="Theme toggle">
            <Moon size={18} className={`${isDarkMode ? 'text-primary' : 'text-muted-foreground'}`} />
            <Switch
              checked={!isDarkMode}
              onCheckedChange={toggleTheme}
              className="data-[state=checked]:bg-primary"
            />
            <Sun size={18} className={`${!isDarkMode ? 'text-primary' : 'text-muted-foreground'}`} />
          </div>
          {pAuthed && (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted/50">
                <Avatar className="h-8 w-8">
                  <AvatarFallback>{initials((authUser?.full_name || (pUser?.email?.address || pUser?.email || 'U').split('@')[0]))}</AvatarFallback>
                </Avatar>
                <div className="text-sm leading-tight">
                  <div className="font-medium">{authUser?.full_name || ((pUser?.email?.address || pUser?.email || '') as string).split('@')[0] || 'User'}</div>
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-40">
                <DropdownMenuItem
                  onClick={async () => {
                    try { await pLogout(); } catch {}
                    try { localStorage.removeItem('auth_user_v1'); window.dispatchEvent(new CustomEvent('auth:change')); } catch {}
                    try { await disconnect(); } catch {}
                    try { toast.success('Signed out'); } catch {}
                  }}
                >
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {authUser && !pAuthed && (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted/50">
                <Avatar className="h-8 w-8">
                  <AvatarFallback>{initials(authUser.full_name)}</AvatarFallback>
                </Avatar>
                <div className="text-sm leading-tight">
                  <div className="font-medium">{authUser.full_name}</div>
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-40">
                <DropdownMenuItem
                  onClick={async () => {
                    try {
                      localStorage.removeItem('auth_user_v1');
                      window.dispatchEvent(new CustomEvent('auth:change'));
                    } catch {}
                    try {
                      await disconnect();
                    } catch {}
                    try {
                      toast.success('Signed out');
                    } catch {}
                  }}
                >
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {SHOW_AUTH_CTA && !pAuthed && !authUser && (
            <Button size="sm" onClick={() => pLogin?.()}>Sign in</Button>
          )}
        </div>
      </header>
      {/* Mobile: second row with full-width nav */}
      <div className="w-full max-w-7xl mx-auto px-4 md:px-6 pb-2 md:hidden">
        <nav role="navigation" aria-label="Primary" className="mt-2 grid grid-cols-3 gap-2 text-[12px]">
          {[
            { to: '/compli', label: 'Home' },
            { to: '/company', label: 'CompliPortal' },
            { to: '/auditor', label: 'AuditorPortal' },
          ].map((item) => {
            const isActive = location.pathname === item.to || (item.to === '/compli' && (location.pathname === '/' || location.pathname === '/compli'));
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={`text-center px-2 py-1.5 rounded-md whitespace-nowrap ${
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export default Header;

