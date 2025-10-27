import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { usePeraWallet } from '@/hooks/usePeraWallet';
import { Shield, UserPlus, LogIn, Loader2, Copy, XCircle, RefreshCw } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';

// Lightweight "auth" persistence
const STORAGE_KEY = 'auth_user_v1';
// Temporary feature flag to disable the auth modal entirely
const DISABLE_AUTH = false;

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
  const { isConnected, connect, disconnect, account } = usePeraWallet();
  const [open, setOpen] = useState(true);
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
    email: '',
    company: '',
    role: '',
    message: '',
    consent: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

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

  useEffect(() => {
    if (DISABLE_AUTH) return;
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
    if (DISABLE_AUTH) return;
    setOpen(!isAuthed);
  }, [isAuthed]);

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

  const onChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const toggleConsent = (checked: boolean) => {
    setForm((f) => ({ ...f, consent: checked }));
  };

  const validate = useCallback(() => {
    const errs: Record<string, string> = {};
    if (!form.wallet_address) errs.wallet_address = 'Wallet is required (connect Pera Wallet).';
    if (!form.full_name) errs.full_name = 'Full name is required.';
    if (!form.email) errs.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Enter a valid email address.';
    if (!form.company) errs.company = 'Company is required.';
    if (!form.role) errs.role = 'Role is required.';
    if (!form.message) errs.message = 'Message is required.';
    if (!form.consent) errs.consent = 'Consent is required.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) { setShowErrorSummary(true); return; }
    try {
      setSubmitting(true);
      // Attempt to upsert the user into Supabase
      const payload: Record<string, unknown> = {
        wallet_address: form.wallet_address,
        full_name: form.full_name,
        email: form.email,
        company: form.company,
        role: form.role,
        message: form.message,
        consent: form.consent,
        ip_address: clientIP,
      };

      let inserted: any = null;
      let { data, error } = await supabase
        .from('contact_submissions')
        .upsert(payload, { onConflict: 'wallet_address' })
        .select()
        .single();

      if (error && /column .* does not exist/i.test(String(error?.message))) {
        // Fallback if ip_address column does not exist
        const fallbackPayload = {
          ...payload,
          metadata: { ip_address: clientIP },
        } as Record<string, unknown>;
        delete fallbackPayload.ip_address;
        const resp = await supabase
          .from('contact_submissions')
          .upsert(fallbackPayload, { onConflict: 'wallet_address' })
          .select()
          .single();
        data = resp.data as any;
        error = resp.error as any;
      }

      if (error) {
        try { toast.error(`Sign up failed: ${String(error?.message || 'Unknown error')}`); } catch {}
        throw error;
      }
      inserted = data;

      // Save to local storage and close
      if (inserted) {
        saveAuth({
          wallet_address: inserted.wallet_address,
          full_name: inserted.full_name,
          email: inserted.email,
          company: inserted.company,
          role: inserted.role,
          message: inserted.message,
          consent: Boolean(inserted.consent),
        } as AuthUser);
      }
      toast.success('Account created. You are now signed in.');
      setOpen(false);
    } finally {
      setSubmitting(false);
    }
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

  const handleSwitchAccount = async () => {
    try {
      await disconnect();
    } catch {}
    await connect();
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
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('[auth] login flow error', e);
      setLoginMessage('Unable to verify your wallet. Please try again or proceed to Sign up.');
      toast.error('Login failed. Please try again.');
    } finally {
      setContinuing(false);
    }
  };
  // When disabled, render nothing
  if (DISABLE_AUTH) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => {
      if (v) setOpen(true);
      else if (!isAuthed && !returning) setOpen(true); // block closing
      else setOpen(false);
    }}>
      <DialogContent hideClose className="w-[92vw] max-w-sm sm:max-w-lg md:max-w-xl border border-border/60 bg-background/90 backdrop-blur-xl shadow-2xl ring-1 ring-border/50 rounded-2xl p-0">

        {/* Sticky header with safe-area padding */}
        <div className="sticky top-0 z-20 bg-background/90 backdrop-blur-sm border-b safe-pt">
          <div className="px-4 py-3 sm:px-6">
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
                    <p className="text-sm text-muted-foreground">Connect your wallet to continue.</p>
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
                    <Button size="sm" variant="outline" onClick={handleSwitchAccount} title="Switch account" className="h-11">
                      <RefreshCw className="h-4 w-4" />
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
            <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
              <Button onClick={handleLoginContinue} disabled={submitting || connecting || continuing} className="min-w-36 w-full sm:w-auto h-11">
                {continuing ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin"/> Checking…</>) : 'Continue'}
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
            <Label htmlFor="wallet_address">Wallet Address</Label>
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

          <div>
            <Label htmlFor="full_name">Full Name</Label>
            <Input id="full_name" name="full_name" value={form.full_name} onChange={onChange} placeholder="Jane Doe" />
            {errors.full_name && <p className="text-sm text-red-500 mt-1">{errors.full_name}</p>}
          </div>

          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" value={form.email} onChange={onChange} placeholder="jane@company.com" />
            {errors.email && <p className="text-sm text-red-500 mt-1">{errors.email}</p>}
          </div>

          <div>
            <Label htmlFor="company">Company</Label>
            <Input id="company" name="company" value={form.company} onChange={onChange} placeholder="Acme Inc." />
            {errors.company && <p className="text-sm text-red-500 mt-1">{errors.company}</p>}
          </div>

          <div>
            <Label htmlFor="role">Role</Label>
            <Input id="role" name="role" value={form.role} onChange={onChange} placeholder="Security Lead" />
            {errors.role && <p className="text-sm text-red-500 mt-1">{errors.role}</p>}
          </div>

          <div className="md:col-span-2">
            <Label htmlFor="message">Message</Label>
            <Input id="message" name="message" value={form.message} onChange={onChange} placeholder="Tell us how you plan to use CompliLedger" />
            {errors.message && <p className="text-sm text-red-500 mt-1">{errors.message}</p>}
          </div>

          <div className="md:col-span-2 flex items-center gap-2 mt-2">
            <Checkbox id="consent" checked={form.consent} onCheckedChange={(v) => toggleConsent(Boolean(v))} />
            <Label htmlFor="consent" className="text-sm text-muted-foreground">
              I consent to the processing of my information to provide access to the platform.
            </Label>
          </div>
          {errors.consent && <p className="text-sm text-red-500 -mt-2 md:col-span-2">{errors.consent}</p>}

          <div className="md:col-span-2 flex flex-col sm:flex-row sm:justify-end gap-3 pt-2">
            <Button type="submit" disabled={!isConnected || submitting} className="min-w-36 w-full sm:w-auto h-11">
              {submitting ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin"/> Signing in…</>) : 'Sign Up'}
            </Button>
          </div>
            </form>

            <p className="text-xs text-muted-foreground mt-2">
              Returning users are signed in automatically after connecting the same wallet.
            </p>
          </TabsContent>
        </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AuthGate;
