import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { usePeraWallet } from '@/hooks/usePeraWallet';
import { Shield, UserPlus, LogIn, Loader2, Copy, XCircle } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { usePrivy } from '@privy-io/react-auth';

// Lightweight "auth" persistence
const STORAGE_KEY = 'auth_user_v1';
// Feature flags
const AUTH_OPTIONAL = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_AUTH_OPTIONAL ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
})();
// Only hide entirely if hide flag is set and optional is NOT set
const DISABLE_AUTH = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_HIDE_AUTH ?? '').trim().toLowerCase();
  const hide = v === '1' || v === 'true';
  return hide && !AUTH_OPTIONAL;
})();

type AuthUser = {
  wallet_address: string;
  full_name: string;
  email: string;
  company: string;
  role: string;
  message: string;
  consent: boolean;
};

function loadAuth(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.wallet_address === 'string') return parsed as AuthUser;
  } catch {}
  return null;
}

function saveAuth(user: AuthUser) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  try {
    window.dispatchEvent(new CustomEvent('auth:change'));
  } catch {}
}

const AuthGate: React.FC = () => {
  const { ready: pReady, authenticated: pAuthed, login: pLogin, user: pUser } = (usePrivy() as any);
  const { isConnected, connect, disconnect, account } = usePeraWallet();
  const [open, setOpen] = useState(!AUTH_OPTIONAL);
  const [returning, setReturning] = useState(false);
  const [isAuthed, setIsAuthed] = useState<boolean>(!!loadAuth());
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [loginMessage, setLoginMessage] = useState<string | null>(null);
  const [clientIP, setClientIP] = useState<string>('');
  const [ipFailed, setIpFailed] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [continuing, setContinuing] = useState<boolean>(false);
  const [showErrorSummary, setShowErrorSummary] = useState<boolean>(false);

  const [form, setForm] = useState({
    wallet_address: '',
    full_name: '',
    company: '',
    role: '',
    message: '',
    consent: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [pendingSignup, setPendingSignup] = useState<any>(null);
  const [pendingLogin, setPendingLogin] = useState<boolean>(false);

  // Check if we should hide the auth gate (after all hooks are called)
  const legacyAuth = loadAuth();
  const hasAnyAuth = !!legacyAuth; // Only local profile grants access; Privy alone does not
  const shouldHide = DISABLE_AUTH || hasAnyAuth;

  // Fetch client IP (best-effort)
  useEffect(() => {
    if (DISABLE_AUTH) return;
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('https://api.ipify.org?format=json');
        if (!mounted) return;
        if (res.ok) {
          const j = await res.json();
          setClientIP(j?.ip || '');
          setIpFailed(false);
        }
      } catch {
        setIpFailed(true);
        try { toast.warning('Could not fetch IP. You can retry.'); } catch {}
      }
    })();
    return () => { mounted = false };
  }, []);

  // Toggle a body class while email verification is active (stable signal)
  useEffect(() => {
    if (DISABLE_AUTH || AUTH_OPTIONAL) return;
    try {
      if (pendingSignup) document.body.classList.add('privy-open');
      else document.body.classList.remove('privy-open');
    } catch {}
    return () => {
      try { document.body.classList.remove('privy-open'); } catch {}
    };
  }, [pendingSignup]);

  // No DOM watcher required

  useEffect(() => {
    if (DISABLE_AUTH || AUTH_OPTIONAL) return;
    try {
      if (open) {
        document.body.classList.add('app-locked');
        try { const sel = (typeof window !== 'undefined' && window.getSelection) ? window.getSelection() : null; sel?.removeAllRanges?.(); } catch {}
      } else {
        document.body.classList.remove('app-locked');
      }
    } catch {}
    return () => {
      try { document.body.classList.remove('app-locked'); } catch {}
    };
  }, [open]);

  // No auto-cancel; user can close Privy to return to AuthGate

  useEffect(() => {
    if (DISABLE_AUTH) return;
    (async () => {
      try {
        const { error } = await supabase
          .from('contact_submissions')
          .select('wallet_address', { count: 'exact', head: true });
        if (error) throw error;
      } catch (e: any) {
        try { toast.error('Supabase unavailable. Check VITE_SUPABASE_URL/ANON_KEY and table schema.'); } catch {}
      }
    })();
  }, []);

  // Respond to auth changes and keep modal open until authed
  useEffect(() => {
    if (DISABLE_AUTH) return;
    const handler = () => setIsAuthed(!!loadAuth());
    window.addEventListener('auth:change', handler);
    handler();
    return () => window.removeEventListener('auth:change', handler);
  }, []);

  useEffect(() => {
    if (DISABLE_AUTH || AUTH_OPTIONAL) return;
    setOpen(!isAuthed);
  }, [isAuthed]);

  useEffect(() => {
    if (DISABLE_AUTH) return;
    if (tab !== 'signup') return;
    if (!isConnected || !account) return;
    (async () => {
      try {
        const { data } = await supabase
          .from('contact_submissions')
          .select('wallet_address')
          .eq('wallet_address', account)
          .maybeSingle();
        if (data && data.wallet_address) {
          setLoginMessage('This wallet is already registered. Please log in.');
          try { toast.error('Wallet already registered. Please log in.'); } catch {}
          setTab('login');
        }
      } catch {}
    })();
  }, [tab, isConnected, account]);

  // Dev shortcut to force-open modal: Cmd/Ctrl + Shift + L
  useEffect(() => {
    if (DISABLE_AUTH) return;
    const onKey = (e: KeyboardEvent) => {
      const isCmdCtrl = e.metaKey || e.ctrlKey;
      if (isCmdCtrl && e.shiftKey && (e.key.toLowerCase() === 'l')) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // When wallet connects, prefill and check if returning user
  useEffect(() => {
    if (DISABLE_AUTH) return;
    if (isConnected && account) {
      setForm((f) => ({ ...f, wallet_address: account }));
      const existing = loadAuth();
      if (existing && existing.wallet_address === account) {
        // Returning: auto-close and allow access
        setReturning(true);
        setOpen(false);
      }
    }
  }, [isConnected, account]);

  // No need to track Privy DOM; we rely on pendingSignup as the single source of truth

  // Complete signup after Privy email verification
  useEffect(() => {
    if (DISABLE_AUTH) return;
    if (pAuthed && pendingSignup && pUser) {
      const privyEmailRaw = pUser?.email?.address || pUser?.email;
      const privyEmail = typeof privyEmailRaw === 'string' ? privyEmailRaw.trim() : '';
      if (!privyEmail) {
        toast.error('Could not read verified email from Privy. Please try again.');
        setPendingSignup(null);
        return;
      }
      (async () => {
        try {
          const isGuest = !pendingSignup.wallet_address;
          // Generate a unique placeholder wallet for guest signups
          let guestAddr: string | null = null;
          if (isGuest) {
            try {
              const { count } = await supabase
                .from('contact_submissions')
                .select('wallet_address', { count: 'exact', head: true })
                .ilike('wallet_address', 'Guest-user-%');
              const next = (typeof count === 'number' ? count + 1 : Math.floor(Date.now() / 1000));
              const padded = String(next).padStart(2, '0');
              guestAddr = `Guest-user-${padded}`;
            } catch {
              // fallback to timestamp if count not available
              guestAddr = `Guest-user-${Math.floor(Date.now() / 1000)}`;
            }
          }
          // Primary payload: only stable columns that definitely exist
          const basePayload: Record<string, unknown> = {
            wallet_address: isGuest ? guestAddr : (pendingSignup.wallet_address || null),
            full_name: pendingSignup.full_name,
            email: privyEmail,
            company: pendingSignup.company || 'N/A',
            role: pendingSignup.role || 'N/A',
            message: pendingSignup.message || '',
            consent: pendingSignup.consent,
          };

          let data: any = null;
          let error: any = null;

          if (pendingSignup.wallet_address) {
            const resp = await supabase
              .from('contact_submissions')
              .upsert(basePayload, { onConflict: 'wallet_address' })
              .select()
              .single();
            data = resp.data as any;
            error = resp.error as any;
          } else {
            const updates = { ...basePayload } as Record<string, unknown>;
            try {
              const { data: byEmail } = await supabase
                .from('contact_submissions')
                .select('email')
                .eq('email', privyEmail)
                .maybeSingle();
              if (byEmail) {
                const u = await supabase
                  .from('contact_submissions')
                  .update(updates)
                  .eq('email', privyEmail)
                  .select()
                  .single();
                data = u.data as any;
                error = u.error as any;
              } else {
                const i = await supabase
                  .from('contact_submissions')
                  .insert(updates)
                  .select()
                  .single();
                data = i.data as any;
                error = i.error as any;
              }
            } catch (e: any) {
              error = e;
            }
          }

          if (error) {
            toast.error(`Signup failed: ${String(error?.message || 'Unknown error')}`);
            setPendingSignup(null);
            return;
          }

          // Skip metadata write to avoid 400s on schemas without JSON columns

          saveAuth({
            wallet_address: (pendingSignup.wallet_address || guestAddr || '') as string,
            full_name: pendingSignup.full_name,
            email: privyEmail,
            company: pendingSignup.company ?? 'N/A',
            role: pendingSignup.role ?? 'N/A',
            message: pendingSignup.message ?? '',
            consent: Boolean(pendingSignup.consent),
          } as AuthUser);

          toast.success('Email verified! Account created successfully.');
          setPendingSignup(null);
          setOpen(false);
        } catch (e) {
          console.error('Signup completion error:', e);
          toast.error('Failed to complete signup. Please try again.');
          setPendingSignup(null);
        }
      })();
    }
  }, [pAuthed, pendingSignup, pUser]);

  // Complete email login (no signup) after Privy OTP
  useEffect(() => {
    if (DISABLE_AUTH) return;
    if (pAuthed && !pendingSignup && pendingLogin && pUser) {
      (async () => {
        try {
          const privyEmailRaw = pUser?.email?.address || pUser?.email;
          const privyEmail = typeof privyEmailRaw === 'string' ? privyEmailRaw.trim() : '';
          if (!privyEmail) throw new Error('Missing email from Privy');
          const { data } = await supabase
            .from('contact_submissions')
            .select('wallet_address, full_name, email, company, role, message, consent')
            .eq('email', privyEmail)
            .maybeSingle();
          if (data && (data.email || data.wallet_address)) {
            saveAuth(data as AuthUser);
            toast.success('Welcome back! Logged in successfully.');
            setOpen(false);
          } else {
            setLoginMessage('No user found for this email. Please sign up.');
            toast.error('No user found for this email. Please sign up.');
            setTab('signup');
            try { localStorage.removeItem('auth_user_v1'); window.dispatchEvent(new CustomEvent('auth:change')); } catch {}
            setOpen(true);
          }
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error('[auth] email login completion error', e);
          toast.error('Login failed. Please try again.');
        } finally {
          setPendingLogin(false);
        }
      })();
    }
  }, [pAuthed, pendingSignup, pendingLogin, pUser]);

  const onChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const toggleConsent = (checked: boolean) => {
    setForm((f) => ({ ...f, consent: checked }));
  };

  const validate = useCallback(() => {
    const errs: Record<string, string> = {};
    if (!form.full_name) errs.full_name = 'Full name is required.';
    if (!form.consent) errs.consent = 'Consent is required.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) { setShowErrorSummary(true); return; }

    try {
      if (!form.wallet_address) {
        setLoginMessage('Please connect Pera Wallet or use "Sign Up as Guest".');
        try { toast.error('Connect wallet or use Sign Up as Guest.'); } catch {}
        return;
      }
      if (form.wallet_address) {
        const { data } = await supabase
          .from('contact_submissions')
          .select('wallet_address')
          .eq('wallet_address', form.wallet_address)
          .maybeSingle();
        if (data && data.wallet_address) {
          setLoginMessage('This wallet is already registered. Please log in.');
          try { toast.error('Wallet already registered. Please log in.'); } catch {}
          setTab('login');
          return;
        }
      }
    } catch {}

    // Store form data temporarily (NOT in Supabase yet)
    const signupData = {
      wallet_address: form.wallet_address,
      full_name: form.full_name,
      company: form.company || 'N/A',
      role: form.role || 'N/A',
      message: form.message || '',
      consent: form.consent,
      ip_address: clientIP,
    };

    setPendingSignup(signupData);
    toast.info('Please verify your email to complete signup.');

    // Trigger Privy email verification
    // Use setTimeout to ensure state updates first
    setTimeout(() => {
      try {
        if (pLogin) {
          pLogin();
        } else {
          console.error('Privy login not available');
          toast.error('Email verification unavailable. Please refresh and try again.');
          setPendingSignup(null);
        }
      } catch (e) {
        console.error('Privy login failed:', e);
        toast.error('Email verification failed. Please try again.');
        setPendingSignup(null);
      }
    }, 100);
  };

  const handleSignUpGuest = async () => {
    if (!validate()) { setShowErrorSummary(true); return; }
    const signupData = {
      wallet_address: '',
      full_name: form.full_name,
      company: form.company || 'N/A',
      role: form.role || 'N/A',
      message: form.message || '',
      consent: form.consent,
      ip_address: clientIP,
    };
    setPendingSignup(signupData);
    toast.info('Please verify your email to complete signup.');
    setTimeout(() => {
      try {
        if (pLogin) {
          pLogin();
        } else {
          toast.error('Email verification unavailable. Please refresh and try again.');
          setPendingSignup(null);
        }
      } catch (e) {
        console.error('Privy login failed:', e);
        toast.error('Email verification failed. Please try again.');
        setPendingSignup(null);
      }
    }, 100);
  };

  const handleDisconnect = async () => {
    try {
      setConnecting(true);
      await disconnect();
      toast.success('Disconnected');
    } finally {
      setConnecting(false);
    }
  };

  const handleCopyAddress = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account);
      toast.success('Address copied');
    } catch {
      toast.error('Could not copy address');
    }
  };



  const handleLoginContinue = async () => {
    setLoginMessage(null);
    if (!isConnected || !account) {
      try {
        setConnecting(true);
        await connect();
      } finally {
        setConnecting(false);
      }
      return;
    }
    try {
      setContinuing(true);
      // Try to find existing profile in Supabase
      const { data, error } = await supabase
        .from('contact_submissions')
        .select('wallet_address, full_name, email, company, role, message, consent')
        .eq('wallet_address', account)
        .maybeSingle();

      if (error) {
        // eslint-disable-next-line no-console
        console.error('[auth] lookup error', error);
        try { toast.error(`Lookup failed: ${String(error?.message || 'Unknown error')}`); } catch {}
      }

      if (data && data.wallet_address) {
        // Update last login IP if column exists (best-effort)
        try {
          const { error: updErr } = await supabase
            .from('contact_submissions')
            .update({ last_login_ip: clientIP })
            .eq('wallet_address', account);
          if (updErr && /column .* does not exist/i.test(String(updErr?.message))) {
            // Retry with metadata JSON if available schema is different
            await supabase
              .from('contact_submissions')
              .update({ metadata: { last_login_ip: clientIP } })
              .eq('wallet_address', account);
          }
        } catch {}

        saveAuth(data as AuthUser);
        toast.success('Welcome back! Logged in successfully.');
        setOpen(false);
        return;
      }

      setLoginMessage('No profile found for this wallet. Please complete sign up.');
      toast.error('User Not Found');
      setTab('signup');
      try { localStorage.removeItem('auth_user_v1'); window.dispatchEvent(new CustomEvent('auth:change')); } catch {}
      setOpen(true);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('[auth] login flow error', e);
      setLoginMessage('Unable to verify your wallet. Please try again or proceed to Sign up.');
      toast.error('Login failed. Please try again.');
    } finally {
      setContinuing(false);
    }
  };
  // When disabled or authenticated, render nothing
  if (shouldHide) return null;

  const gateOpen = open;

  return (
    <Dialog open={gateOpen} modal={false} onOpenChange={(v) => {
      // In optional mode, allow closing freely and never force-open
      if (!AUTH_OPTIONAL) {
        if (!v && !isAuthed && !returning) return;
      }
      setOpen(v);
    }}>
      <DialogContent
        hideClose
        className="app-dialog-content w-[92vw] max-w-sm sm:max-w-lg md:max-w-xl border border-border/60 bg-background shadow-2xl ring-1 ring-border/50 rounded-2xl p-0"
        style={(pendingSignup || pendingLogin) ? { pointerEvents: 'none' } : {}}
      >

        {/* Sticky header with safe-area padding */}
        <div className="sticky top-0 z-20 bg-background border-b safe-pt">
          <div className="px-4 py-3 sm:px-6">
            {/* header content */}
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl sm:text-2xl">
                <Shield className="h-6 w-6 text-primary" />
                Welcome to CompliLedger
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Enterprise-grade. Wallet-first access. Verify faster.
              </DialogDescription>
            </DialogHeader>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'login' | 'signup')}>
          <TabsList className="mb-4 transition-all w-full">
            <TabsTrigger value="login" className="transition-colors">Login</TabsTrigger>
            <TabsTrigger value="signup" className="transition-colors">Sign up</TabsTrigger>
          </TabsList>

          <TabsContent value="login" className="space-y-4">
            <div className="rounded-xl p-4 md:p-5 border border-border/60 bg-muted/10">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <p className="font-medium">Pera Wallet</p>
                  {isConnected && account ? (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Connected:</span>
                      <span className="px-2 py-1 rounded-md bg-muted/40 border border-border/50 font-mono text-xs max-w-[70vw] sm:max-w-[22rem] md:max-w-xs truncate">
                        {account}
                      </span>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Optional: Connect your wallet to unlock on-chain features.</p>
                  )}
                </div>
                {!isConnected ? (
                  <Button size="sm" onClick={async () => { try { setConnecting(true); await connect(); } finally { setConnecting(false); } }} className="min-w-32 w-full sm:w-auto h-11" disabled={connecting}>
                    {connecting ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin"/> Connecting…</>) : (<><UserPlus className="h-4 w-4 mr-2" /> Connect Wallet</>)}
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" disabled className="h-11">
                      <LogIn className="h-4 w-4 mr-2" /> Wallet Connected
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleCopyAddress} title="Copy address" className="h-11">
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="destructive" onClick={handleDisconnect} title="Disconnect" className="h-11">
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
              {ipFailed && (
                <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                  <span>Couldn’t fetch your IP.</span>
                  <Button size="sm" className="h-6 px-2 py-0 text-xs" variant="outline" onClick={async () => {
                    try {
                      const res = await fetch('https://api.ipify.org?format=json');
                      if (res.ok) { const j = await res.json(); setClientIP(j?.ip || ''); setIpFailed(false); toast.success('IP fetched'); }
                    } catch {}
                  }}>Retry</Button>
                </div>
              )}
            </div>
            {loginMessage && <p className="text-sm text-amber-600">{loginMessage}</p>}
            <div className="flex items-center gap-2 my-2">
              <Separator className="flex-1" />
              <span className="text-xs text-muted-foreground uppercase tracking-wider">or</span>
              <Separator className="flex-1" />
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
              <Button onClick={handleLoginContinue} disabled={submitting || connecting || continuing} className="min-w-36 w-full sm:w-auto h-11">
                {continuing ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin"/> Checking…</>) : 'Login with Wallet'}
              </Button>
              <Button variant="outline" onClick={async () => {
                try {
                  setPendingLogin(true);
                  if (pAuthed && pUser?.email) {
                    // Already authenticated with Privy: trigger completion
                    // Completion effect will pick this up
                  } else if (pLogin) {
                    await pLogin();
                  } else {
                    toast.error('Email login unavailable. Please refresh and try again.');
                    setPendingLogin(false);
                  }
                } catch (e) {
                  // eslint-disable-next-line no-console
                  console.error('[auth] email login failed', e);
                  toast.error('Email login failed. Please try again.');
                  setPendingLogin(false);
                }
              }} className="min-w-36 w-full sm:w-auto h-11">
                Login with Email
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="signup" className="space-y-4">
            {/* Wallet connect reminder */}
            <div className="rounded-xl p-4 md:p-5 border border-border/60 bg-muted/10">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <p className="font-medium">Pera Wallet</p>
                  {isConnected && account ? (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Connected:</span>
                      <span className="px-2 py-1 rounded-md bg-muted/40 border border-border/50 font-mono text-xs max-w-[70vw] sm:max-w-[22rem] md:max-w-xs truncate">
                        {account}
                      </span>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Connect your wallet to continue.</p>
                  )}
                </div>
                {!isConnected ? (
                  <Button size="sm" onClick={async () => { try { setConnecting(true); await connect(); } finally { setConnecting(false); } }} className="min-w-32 w-full sm:w-auto h-11" disabled={connecting}>
                    {connecting ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin"/> Connecting…</>) : (<><UserPlus className="h-4 w-4 mr-2" /> Connect Wallet</>)}
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" disabled className="h-11">
                    <LogIn className="h-4 w-4 mr-2" /> Wallet Connected
                  </Button>
                )}
              </div>
              {ipFailed && (
                <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                  <span>Couldn’t fetch your IP.</span>
                  <Button size="sm" className="h-6 px-2 py-0 text-xs" variant="outline" onClick={async () => {
                    try {
                      const res = await fetch('https://api.ipify.org?format=json');
                      if (res.ok) { const j = await res.json(); setClientIP(j?.ip || ''); setIpFailed(false); toast.success('IP fetched'); }
                    } catch {}
                  }}>Retry</Button>
                </div>
              )}
            </div>

            {/* Error summary */}
            {showErrorSummary && Object.keys(errors).length > 0 && (
              <div className="rounded-lg border border-amber-300/60 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 text-amber-800 dark:text-amber-200 text-sm" aria-live="polite" role="status">
                Please fix {Object.keys(errors).length} field{Object.keys(errors).length>1?'s':''} below.
              </div>
            )}

            {/* Sign up form */}
            <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4 transition-all">
              <div className="md:col-span-2">
                <Label htmlFor="wallet_address">Wallet Address (optional)</Label>
                <Input
                  id="wallet_address"
                  name="wallet_address"
                  value={form.wallet_address}
                  onChange={onChange}
                  placeholder="Connect to auto-fill"
                  readOnly
                />
                {errors.wallet_address && <p className="text-sm text-red-500 mt-1">{errors.wallet_address}</p>}
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="full_name">Full Name</Label>
                <Input id="full_name" name="full_name" value={form.full_name} onChange={onChange} placeholder="Jane Doe" />
                {errors.full_name && <p className="text-sm text-red-500 mt-1">{errors.full_name}</p>}
              </div>

              <div className="md:col-span-2 flex items-center gap-2 mt-2">
                <Checkbox id="consent" checked={form.consent} onCheckedChange={(v) => toggleConsent(Boolean(v))} />
                <Label htmlFor="consent" className="text-sm text-muted-foreground">
                  I consent to the processing of my information to provide access to the platform.
                </Label>
              </div>
              {errors.consent && <p className="text-sm text-red-500 -mt-2 md:col-span-2">{errors.consent}</p>}
              <div className="md:col-span-2 flex items-center gap-2">
                <Separator className="flex-1" />
                <span className="text-xs text-muted-foreground uppercase tracking-wider">or</span>
                <Separator className="flex-1" />
              </div>
              <div className="md:col-span-2 flex flex-col sm:flex-row sm:justify-end gap-3 pt-2">
                <Button type="submit" disabled={submitting} className="min-w-36 w-full sm:w-auto h-11">
                  {submitting ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin"/> Signing in…</>) : 'Sign Up with Wallet'}
                </Button>
                <Button type="button" variant="outline" onClick={handleSignUpGuest} className="min-w-36 w-full sm:w-auto h-11">
                  Sign Up as Guest
                </Button>
              </div>
            </form>

            <p className="text-xs text-muted-foreground mt-2">
              Returning users are signed in automatically. No wallet? You can sign up as a guest and connect later to mint your NFT.
            </p>
          </TabsContent>
        </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AuthGate;
