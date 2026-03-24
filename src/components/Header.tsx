
import React, { useState, useEffect } from 'react';
import Logo from './Logo';
import { Button } from '@/components/ui/button';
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
  const [authUser, setAuthUser] = useState<null | {
    wallet_address: string;
    full_name: string;
    email: string;
    company?: string;
    role?: string;
  }>(null);
  const location = useLocation();
  const { disconnect } = usePeraWallet();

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

  return (
    <div className="sticky top-3 z-50 px-3 safe-px">
      <div className="w-full max-w-7xl mx-auto rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.45)] text-[rgb(242,242,242)]">
        <header role="banner" className="w-full py-1.5 px-3 md:px-5 flex items-center justify-between">
          <div className="p-0.5">
            <Logo />
          </div>

        {/* Mobile controls on right (md:hidden) */}
        <div className="flex md:hidden items-center gap-2">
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
            { to: '/regulations', label: 'RegPortal' },
            { to: '/auditor', label: 'AuditPortal' },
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
          <a
            href="https://devsync.compliledger.com/portal/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-md transition-colors text-muted-foreground hover:text-foreground hover:bg-muted/50"
          >
            Devloper Portal
          </a>
        </nav>

        {/* Right controls */}
        <div className="hidden md:flex items-center gap-3">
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
            <Button size="sm" className="bg-white text-black hover:bg-white/90" onClick={() => pLogin?.()}>Sign in</Button>
          )}
        </div>
        </header>
        {/* Mobile: second row with full-width nav */}
        <div className="w-full px-3 md:px-5 pb-2 md:hidden">
          <nav role="navigation" aria-label="Primary" className="mt-2 grid grid-cols-4 gap-2 text-[11px]">
          {[
            { to: '/compli', label: 'Home' },
            { to: '/company', label: 'CompliPortal' },
            { to: '/regulations', label: 'Regulations' },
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
    </div>
  );
};

export default Header;

