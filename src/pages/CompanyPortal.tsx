import React, { useEffect, useRef, useState } from 'react';
import { Upload, Shield, FileCheck, Download, ExternalLink, Copy, Star, Microscope } from 'lucide-react';
import { OscalAssessmentPanel } from '@/components/oscal/OscalAssessmentPanel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { artifactsApi, verificationApi, BASE_URL, feedbackApi, walletAuthApi, nftApi, nftLogApi, ghSentiApi, oscalApi } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { usePrivy } from '@privy-io/react-auth';
import { usePeraWallet } from '@/hooks/usePeraWallet';
import { signChallengeTransaction } from '@/lib/walletAuth';
import algosdk from 'algosdk';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { explainGhSentiError, explainGithubFileFetchError, explainEdgeInvokeError, explainSubmitError, describeFileSizeTip, explainPasteUnsupported, createSupportMailto } from '@/lib/errors';

const CompanyPortal = () => {
  const { authenticated: privyAuthed, user: privyUser } = (usePrivy() as any);
  const privyEmail: string | null = privyAuthed ? (privyUser?.email?.address || privyUser?.email || null) : null;
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [artifactId, setArtifactId] = useState<string | null>(null);
  const [artifactHash, setArtifactHash] = useState<string | null>(null);
  const [artifactDetails, setArtifactDetails] = useState<any | null>(null);
  const [profiles, setProfiles] = useState<{ id: string; name: string }[]>([
    { id: 'default', name: 'FedRAMP High' },
  ]);
  const [complianceStandard, setComplianceStandard] = useState('default');
  // Provide a safe fallback so the UI remains usable if the backend list is empty
  const FALLBACK_PROFILES: { id: string; name: string }[] = [
    { id: 'default', name: 'FedRAMP High' },
  ];
  const [usedFallback, setUsedFallback] = useState(true);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [complianceScore, setComplianceScore] = useState<number | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<'pending' | 'verified' | 'failed' | null>(null);
  const [statusData, setStatusData] = useState<any | null>(null);
  const pollingRef = useRef<number | null>(null);
  const [shouldPoll, setShouldPoll] = useState(false);
  const { toast } = useToast();
  const [pasteJson, setPasteJson] = useState<string>('');
  const [githubUrl, setGithubUrl] = useState<string>('');
  const [githubBusy, setGithubBusy] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'file' | 'paste' | 'github'>('file');
  // Artifact type selection and detection
  const [artifactKind, setArtifactKind] = useState<'sbom' | 'oscal' | 'smart_contract'>('sbom');
  const [detectedKind, setDetectedKind] = useState<'sbom' | 'oscal' | 'smart_contract' | null>(null);
  const [detectedHint, setDetectedHint] = useState<string | null>(null);
  const [oscalModel, setOscalModel] = useState<'component-definition' | 'ssp' | 'sar' | 'poam'>('component-definition');

  const detectArtifactKind = (input: { text?: string | null; obj?: any; filename?: string | null }): 'sbom' | 'oscal' | 'smart_contract' | null => {
    try {
      const { text, obj, filename } = input || {};
      const lowerName = String(filename || '').toLowerCase();
      // Smart contract sniff first (plain text)
      if (text && (/pragma\s+solidity\b/i.test(text) || /\bcontract\s+[A-Za-z_][A-Za-z0-9_]*/.test(text))) {
        setDetectedKind('smart_contract'); setDetectedHint('Smart Contract'); return 'smart_contract';
      }
      // Quick XML sniff for CycloneDX
      if (text && /<\s*bom\b/i.test(text)) { setDetectedKind('sbom'); setDetectedHint('CycloneDX (XML)'); return 'sbom'; }
      let o = obj;
      if (!o && text && /\{/.test(text.trim().slice(0, 1))) {
        try { o = JSON.parse(text); } catch {}
      }
      if (o && typeof o === 'object') {
        // SBOM signals: CycloneDX/SPDX/gh-senti packages
        const isCyclone = (typeof o.bomFormat === 'string' && /cyclonedx/i.test(o.bomFormat)) || Array.isArray((o as any).components) || typeof (o as any).specVersion === 'string';
        const isSpdx = typeof (o as any).spdxVersion === 'string' || typeof (o as any).SPDXID === 'string' || Array.isArray((o as any).documentDescribes);
        const isPkg = Array.isArray((o as any).packages) || typeof (o as any).package_count === 'number';
        if (isCyclone || isSpdx || isPkg) {
          setDetectedKind('sbom');
          setDetectedHint(isCyclone ? 'CycloneDX' : (isSpdx ? 'SPDX' : 'Packages'));
          return 'sbom';
        }
        // OSCAL signals (top-level documents)
        const oscalKeys = ['component-definition', 'system-security-plan', 'assessment-plan', 'assessment-results', 'plan-of-action-and-milestones'];
        const foundOscalKey = oscalKeys.find((k) => Object.prototype.hasOwnProperty.call(o, k));
        if (foundOscalKey || typeof (o as any)['oscal-version'] === 'string') {
          setDetectedKind('oscal');
          setDetectedHint(foundOscalKey ? foundOscalKey : 'OSCAL JSON');
          try {
            if (foundOscalKey === 'system-security-plan') setOscalModel('ssp');
            else if (foundOscalKey === 'assessment-results') setOscalModel('sar');
            else if (foundOscalKey === 'plan-of-action-and-milestones') setOscalModel('poam');
            else if (foundOscalKey === 'component-definition') setOscalModel('component-definition');
          } catch {}
          return 'oscal';
        }
      }
      // Fallback by extension
      if (lowerName.endsWith('.xml')) { setDetectedKind('sbom'); setDetectedHint('XML'); return 'sbom'; }
      if (lowerName.endsWith('.sol')) { setDetectedKind('smart_contract'); setDetectedHint('Smart Contract'); return 'smart_contract'; }
    } catch {}
    setDetectedKind(null); setDetectedHint(null);
    return null;
  };

  const inferOscalModelType = (o: any): string => {
    try {
      if (o && typeof o === 'object') {
        if (Object.prototype.hasOwnProperty.call(o, 'component-definition')) return 'component-definition';
        if (Object.prototype.hasOwnProperty.call(o, 'system-security-plan')) return 'ssp';
        if (Object.prototype.hasOwnProperty.call(o, 'assessment-results')) return 'sar';
        if (Object.prototype.hasOwnProperty.call(o, 'plan-of-action-and-milestones')) return 'poam';
      }
    } catch {}
    return 'component-definition';
  };
  const extractOscalTitle = (o: any): string => {
    try {
      const cd = o['component-definition'];
      const ssp = o['system-security-plan'];
      const sar = o['assessment-results'];
      const poam = o['plan-of-action-and-milestones'];
      const anyDoc = cd || ssp || sar || poam || o;
      const meta = (anyDoc && (anyDoc.metadata ?? (anyDoc as any)['metadata'])) || null;
      const t = meta ? (meta.title ?? (meta as any)['title'] ?? null) : null;
      if (typeof t === 'string' && t.trim()) return t.trim();
    } catch {}
    return 'OSCAL Artifact';
  };

  const showKindMismatchToast = (det: 'sbom' | 'oscal' | 'smart_contract' | null) => {
    if (!det || det === artifactKind) return;
    const selected = artifactKind.toUpperCase();
    const detected = det.toUpperCase();
    const t = toast({ title: 'Format check', description: '' as any });
    t.update({
      id: t.id,
      description: (
        <span>
          This file looks like {detected}, but you chose {selected}.{' '}
          <button
            className="underline"
            onClick={() => { setArtifactKind(det); t.dismiss(); }}
          >
            Use {detected} flow
          </button>
          <button
            className="underline ml-3"
            onClick={() => { t.dismiss(); }}
          >
            Keep {selected}
          </button>
        </span>
      )
    });
  };
  // Findings state
  const [findings, setFindings] = useState<any[]>([]);
  const [controlsPassed, setControlsPassed] = useState<number | null>(null);
  const [controlsFailed, setControlsFailed] = useState<number | null>(null);
  // Debug option: allow skipping oracle submission
  const [skipOracle, setSkipOracle] = useState(false);
  const [aiDisclaimerOpen, setAiDisclaimerOpen] = useState(false);
  const [aiDisclaimerAccepted, setAiDisclaimerAccepted] = useState(false);
  // OSCAL links (fields may be absent; mark optional to avoid type errors)
  const [oscalLinks, setOscalLinks] = useState<null | {
    directory_cid?: string;
    directory_url?: string;
    component_definition?: string;
    assessment_plan?: string;
    assessment_results?: string;
    poam?: string;
    system_security_plan?: string;
  }>(null);
  // OSCAL Advanced Assessment state - tracks whether to show the new assessment panel
  const [showOscalAssessmentPanel, setShowOscalAssessmentPanel] = useState(false);
  const [oscalAssessmentId, setOscalAssessmentId] = useState<string | null>(null);
  // Removed unused: reportsReady/retry, advanced toggle, network constants, and request-scoped ids
  const [showAdvanced, setShowAdvanced] = useState(false);
  // Explorer base URL (used for external links)
  const NETWORK_BASE = 'https://testnet.explorer.perawallet.app';
  const FALLBACK_REGISTRY_TX_LIST = 'https://testnet.explorer.perawallet.app/transactions/?transaction_list_address=5IGW4MX4LXEXU6OX4QBUJ2TZ2AH6DWMADY5HPJ6NAI3D7RPTQNEDMOGR6A';
  // Summary polling ref
  const summaryRef = useRef<number | null>(null);
  // Slow mode for summary polling after we already have score + directory
  const summarySlowModeRef = useRef<boolean>(false);
  const summarySlowTickRef = useRef<number>(0);
  // Guard to ignore stale updates from previous runs
  const activeArtifactRef = useRef<string | null>(null);
  // Guard findings loader
  const findingsLoadedForRef = useRef<string | null>(null);
  const findingsLoadingRef = useRef<boolean>(false);
  // Track the current verification request id and avoid double-sync on completion per artifact hash
  const verificationRequestIdRef = useRef<string | null>(null);
  const runSyncDoneForHashRef = useRef<string | null>(null);
  // Ensure we upsert early metrics only once per run before completion
  const metricsSyncDoneForHashRef = useRef<string | null>(null);
  // Avoid refetching download links repeatedly per request
  // const downloadedForRequestRef = useRef<string | null>(null); // removed: using reports endpoint directly
  // Removed results/status by request fallbacks; rely on summary and reports only
  const reportsAttemptedForArtifactRef = useRef<string | null>(null);
  // Count how many times we've retried /reports for the current artifact
  const reportsAttemptCountRef = useRef<number>(0);
  // Live summary payload to render steps and status
  const [summary, setSummary] = useState<any | null>(null);
  // When summary says completed but no OSCAL URLs/CIDs, stop polling and show message
  const [reportsUnavailable, setReportsUnavailable] = useState<string | null>(null);
  // GA: fire a custom event on mount (page_view is handled globally)
  useEffect(() => {
    try {
      const g: any = (window as any).gtag;
      if (typeof g === 'function') {
        g('event', 'view_company_portal', {
          page_location: window.location.href,
          page_path: window.location.pathname + window.location.search,
          page_title: 'Company Portal',
        });
      }
    } catch {}
  }, []);
  const noUrlCompletedRef = useRef(0);
  // Smooth progress animation while waiting for first summary
  const progressTickerRef = useRef<number | null>(null);
  // Smooth progress target and timing config
  const progressTargetRef = useRef<number>(0);
  const progressConfigRef = useRef<{ p1Ceil: number; p1Ms: number; p2Ceil: number; p2Ms: number; startTs: number }>({ p1Ceil: 60, p1Ms: 43000, p2Ceil: 85, p2Ms: 30000, startTs: 0 });
  // Estimated read time (minutes) for assessment results
  const [readMinutes, setReadMinutes] = useState<number | null>(null);
  const { pera, account, isConnected, connect } = usePeraWallet();
  const [walletJwt, setWalletJwt] = useState<string | null>(null);
  const nftPollRef = useRef<number | null>(null);
  const nftLoggedRef = useRef<boolean>(false);
  const [nftFlow, setNftFlow] = useState<'idle'|'challenging'|'signing'|'verifying'|'minting'|'polling'|'waiting_optin'|'transferred'|'error'>('idle');
  const [nftInfo, setNftInfo] = useState<{ status?: string | null; token_id?: string | number | null; explorer_asset?: string | null; explorer_tx?: string | null; need_opt_in?: boolean | null } | null>(null);
  const [mintDialogOpen, setMintDialogOpen] = useState(false);
  const [nftImageUrl, setNftImageUrl] = useState<string | null>(null);
  const [nftName, setNftName] = useState<string | null>(null);
  const [mintDialogHasAutoOpened, setMintDialogHasAutoOpened] = useState(false);
  const [mintDialogDismissed, setMintDialogDismissed] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);
  const [sparkles, setSparkles] = useState<Array<{ top: number; left: number; delay: number }>>([]);
  const FALLBACK_NFT_IMAGE = 'https://cf-ipfs.com/ipfs/bafkreie2bqtob7y6ocbxrbwfgm3idzi7xulaxy7d4zdfq4ljtm2cjcucwy';
  const [imgSrc, setImgSrc] = useState<string>(FALLBACK_NFT_IMAGE);
  const [imgAttempts, setImgAttempts] = useState<number>(0);

  const nextGatewayUrl = (src: string): string | null => {
    try {
      const m = src.match(/https?:\/\/[^/]+\/ipfs\/([^/?#]+)(.*)/i);
      if (!m) return null;
      const cid = m[1];
      const rest = m[2] || '';
      const host = (() => { try { return new URL(src).host; } catch { return ''; } })();
      const order = [
        'cf-ipfs.com',
        'ipfs.io',
        'dweb.link',
        'nftstorage.link',
        'gateway.pinata.cloud',
      ];
      const idx = Math.max(0, order.indexOf(host));
      for (let i = 1; i <= order.length; i++) {
        const h = order[(idx + i) % order.length];
        const candidate = `https://${h}/ipfs/${cid}${rest}`;
        if (candidate !== src) return candidate;
      }
      return null;
    } catch { return null; }
  };

  // Parse owner/repo from input supporting full URLs and shorthand "owner/repo" and optional ref as owner/repo@ref
  const parseGithubRepo = (raw: string): { owner: string; repo: string; ref?: string } | null => {
    try {
      const s = (raw || '').trim().replace(/^git\+/, '');
      // If full URL
      if (/^https?:\/\//i.test(s)) {
        const url = new URL(s);
        if (!/github\.com$/i.test(url.hostname) && !/github\.com$/i.test(url.hostname.replace(/^www\./, ''))) return null;
        const parts = url.pathname.split('/').filter(Boolean);
        if (parts.length < 2) return null;
        const owner = parts[0];
        let repo = parts[1];
        repo = repo.replace(/\.git$/i, '');
        return owner && repo ? { owner, repo } : null;
      }
      // Shorthand: owner/repo
      const atIdx = s.indexOf('@');
      const base = atIdx > 0 ? s.slice(0, atIdx) : s;
      const ref = atIdx > 0 ? s.slice(atIdx + 1) : undefined;
      const parts = base.split('/').filter(Boolean);
      if (parts.length === 2) {
        const owner = parts[0];
        let repo = parts[1].replace(/\.git$/i, '');
        return owner && repo ? { owner, repo, ref: (ref && ref.trim()) || undefined } : null;
      }
      return null;
    } catch { return null; }
  };

  const getAuthedName = (): string => {
    try {
      const raw = localStorage.getItem('auth_user_v1');
      if (raw) {
        const u = JSON.parse(raw);
        const n = typeof u?.full_name === 'string' ? u.full_name : null;
        if (n) return n;
      }
    } catch {}
    const em = privyEmail || '';
    if (typeof em === 'string' && em.includes('@')) return em.split('@')[0] || 'User';
    return 'User';
  };

  useEffect(() => {
    if (mintDialogOpen) {
      const arr = Array.from({ length: 14 }).map(() => ({ top: Math.random() * 100, left: Math.random() * 100, delay: Math.floor(Math.random() * 400) }));
      setSparkles(arr);
      setShowSparkles(true);
      const t = window.setTimeout(() => setShowSparkles(false), 1400) as any;
      return () => { window.clearTimeout(t); };
    }
  }, [mintDialogOpen]);

  // Initialize image source when we learn (or change) the NFT media URL or dialog opens
  useEffect(() => {
    const first = nftImageUrl ? ipfsToHttp(nftImageUrl) : FALLBACK_NFT_IMAGE;
    setImgSrc(first);
    setImgAttempts(0);
  }, [nftImageUrl, mintDialogOpen]);

  // Feedback: gated, step-by-step flow
  const [feedbackStep, setFeedbackStep] = useState<'hidden'|'stars'|'details'|'consent'|'done'>('hidden');
  const [feedbackId, setFeedbackId] = useState<number | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<number | null>(null);
  const [feedbackNps, setFeedbackNps] = useState<number | null>(null);
  const [feedbackComment, setFeedbackComment] = useState<string>('');
  const [feedbackBusy, setFeedbackBusy] = useState<boolean>(false);

  const getAuthedEmail = (): string | null => {
    if (privyEmail) return privyEmail;
    try {
      const raw = localStorage.getItem('auth_user_v1');
      if (!raw) return null;
      const u = JSON.parse(raw);
      const em = (u && typeof u.email === 'string') ? u.email : null;
      return em || null;
    } catch { return null; }
  };

  const ipfsToHttp = (u: string): string => {
    if (!u) return u;
    if (u.startsWith('ipfs://')) return `https://cf-ipfs.com/ipfs/${u.slice(7)}`;
    return u;
  };

  const loadNftMedia = async (assetId: number | string) => {
    try {
      const idxUrl = `https://testnet-idx.algonode.cloud/v2/assets/${assetId}`;
      const meta = await fetch(idxUrl).then((r) => r.json()).catch(() => null);
      const params = (meta && (meta.asset || meta['asset']) && (meta.asset.params || meta['asset'].params)) || null;
      let murl = (params && (params.url || params['url'])) || '';
      if (typeof murl === 'string' && /#arc3$/i.test(murl)) murl = murl.replace(/#arc3$/i, '');
      let httpUrl = typeof murl === 'string' ? ipfsToHttp(murl) : '';
      let img: string | null = null;
      let nameVal: string | null = (params && ((params['name'] as any) || (params['unit-name'] as any))) || null;
      if (httpUrl) {
        const j = await fetch(httpUrl, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
        if (j && typeof j.image === 'string') img = ipfsToHttp(j.image);
        if (!nameVal && j && typeof j.name === 'string') nameVal = j.name;
      }
      if (img) setNftImageUrl(img);
      if (nameVal) setNftName(nameVal);
    } catch {}
  };

  const ensureWalletJwt = async (): Promise<{ jwt: string; address: string }> => {
    const prior = walletJwt;
    const pickValid = (a?: string | null) => (a && algosdk.isValidAddress(String(a))) ? String(a) : null;
    let addr = pickValid(account) || pickValid(getAuthedWallet());
    const decodeJwt = (t?: string | null) => {
      if (!t) return null as null | Record<string, any>;
      try {
        const parts = t.split('.');
        if (parts.length < 2) return null;
        const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = b64.padEnd(b64.length + (4 - (b64.length % 4)) % 4, '=');
        const json = atob(pad);
        return JSON.parse(json) as Record<string, any>;
      } catch { return null; }
    };
    const claims = decodeJwt(prior);
    const claimAddr = pickValid((claims?.wallet_address || claims?.address || null) as any);
    // If we have no detected addr but JWT has a valid one, use it as addr
    if (!addr && claimAddr) addr = claimAddr;
    if (!addr) {
      try { await connect(); } catch {}
      for (let i = 0; i < 5 && !addr; i++) {
        try {
          const addrs = await (pera as any).reconnectSession();
          if (Array.isArray(addrs) && addrs.length > 0) {
            addr = pickValid(addrs[0]);
          }
        } catch {}
        if (!addr) {
          addr = pickValid(account) || pickValid(getAuthedWallet());
        }
        if (!addr) {
          await new Promise((r) => setTimeout(r, 300));
        }
      }
      if (!addr) {
        const email = getAuthedEmail();
        if (email) {
          try {
            const { data } = await supabase.from('contact_submissions').select('wallet_address').eq('email', email).maybeSingle();
            const dbAddr = pickValid((data as any)?.wallet_address || null);
            if (dbAddr) addr = dbAddr;
          } catch {}
        }
      }
    }
    if (!addr) throw new Error('Connect Pera Wallet (TestNet) to claim the NFT');
    const normalizedAddr = String(addr).trim();
    if (!algosdk.isValidAddress(normalizedAddr)) {
      throw new Error('Detected wallet is not a valid Algorand address. Please connect Pera (TestNet).');
    }
    try {
      // Persist Algorand address into legacy auth and Supabase so email-based flows work
      const email = getAuthedEmail();
      if (email) {
        try {
          const raw = localStorage.getItem('auth_user_v1');
          if (raw) {
            const u = JSON.parse(raw);
            if (u && u.wallet_address !== normalizedAddr) {
              u.wallet_address = normalizedAddr;
              localStorage.setItem('auth_user_v1', JSON.stringify(u));
              window.dispatchEvent(new CustomEvent('auth:change'));
            }
          }
        } catch {}
        try {
          await supabase.from('contact_submissions').upsert(
            { email, wallet_address: normalizedAddr, updated_at: new Date().toISOString() },
            { onConflict: 'email' }
          );
        } catch {}
      }
    } catch {}
    // Reuse JWT only if it has a valid wallet address claim, and it matches (if we have a concrete addr)
    if (prior && claimAddr && (!normalizedAddr || claimAddr === normalizedAddr)) {
      return { jwt: prior, address: claimAddr };
    }
    setNftFlow('challenging');
    try { console.debug('[nft] using address for challenge', normalizedAddr); } catch {}
    const ch = await walletAuthApi.challenge(normalizedAddr);
    setNftFlow('signing');
    let signed: string;
    try {
      signed = await signChallengeTransaction(pera as any, normalizedAddr, (ch as any)?.message, ch.nonce);
    } catch {
      try { await (pera as any).reconnectSession(); } catch {}
      try { await connect(); } catch {}
      await new Promise((r) => setTimeout(r, 350));
      signed = await signChallengeTransaction(pera as any, normalizedAddr, (ch as any)?.message, ch.nonce);
    }
    setNftFlow('verifying');
    let v;
    try {
      v = await walletAuthApi.verify(normalizedAddr, ch.nonce, signed);
    } catch {
      await new Promise((r) => setTimeout(r, 400));
      v = await walletAuthApi.verify(normalizedAddr, ch.nonce, signed);
    }
    const token = v.token;
    try { localStorage.setItem('wallet_jwt', token); } catch {}
    setWalletJwt(token);
    return { jwt: token, address: normalizedAddr };
  };

  const startNftPolling = (fid: number, jwt: string | null) => {
    if (nftPollRef.current) { window.clearTimeout(nftPollRef.current); nftPollRef.current = null; }
    const loop = async () => {
      try {
        let st: any;
        if (jwt) st = await nftApi.status(fid, jwt);
        else {
          const email = getAuthedEmail();
          if (!email) throw new Error('Missing email');
          st = await feedbackApi.nftStatus(fid, email);
        }
        setNftInfo({ status: st.status, token_id: st.token_id, explorer_asset: st.explorer_asset, explorer_tx: st.explorer_tx, need_opt_in: (st as any)?.need_opt_in ?? null });
        const s = String(st.status || '').toUpperCase();
        if (s === 'TRANSFERRED') { setNftFlow('transferred'); }
        if (s === 'WAITING_FOR_OPTIN') { setNftFlow('waiting_optin'); }
        else { setNftFlow('polling'); }
        if (s === 'MINTED' || s === 'TRANSFERRED') {
          // Open modal once
          if (!mintDialogHasAutoOpened && !mintDialogDismissed) {
            setMintDialogOpen(true);
            setMintDialogHasAutoOpened(true);
            if (st?.token_id && !nftImageUrl) { try { void loadNftMedia(st.token_id as any); } catch {} }
          }
          // Log once to Edge Function
          if (!nftLoggedRef.current) {
            nftLoggedRef.current = true;
            try {
              await nftLogApi.logMint({
                nft_proof_id: Number(st.nft_proof_id ?? fid),
                feedback_id: fid,
                status: st.status,
                token_id: st.token_id,
                tx_hash: st.tx_hash,
                chain: st.chain,
                explorer_asset: st.explorer_asset,
                explorer_tx: st.explorer_tx,
                minted_at: st.minted_at,
                error_code: st.error_code,
              });
            } catch {}
          }
          // Stop polling after minted/transferred
          if (nftPollRef.current) { window.clearTimeout(nftPollRef.current); nftPollRef.current = null; }
          return;
        }
      } catch {}
      nftPollRef.current = window.setTimeout(loop, 3500) as any;
    };
    setNftFlow('polling');
    nftPollRef.current = window.setTimeout(loop, 0) as any;
  };

  const handleClaimNft = async () => {
    if (!feedbackId) { toast({ title: 'Feedback required', description: 'Submit feedback first.', variant: 'destructive' }); return; }
    try {
      setMintDialogHasAutoOpened(false);
      setMintDialogDismissed(false);
      let jwt: string | null = null;
      let address: string | null = null;
      try {
        const tmp = await ensureWalletJwt();
        jwt = tmp.jwt; address = tmp.address;
      } catch (authErr) {
        const email = getAuthedEmail();
        if (!email) throw authErr;
        const pickValid = (a?: string | null) => (a && algosdk.isValidAddress(String(a))) ? String(a) : null;
        address = pickValid(account) || pickValid(getAuthedWallet());
        if (!address) throw authErr;
        setNftFlow('minting');
        const res = await feedbackApi.mintNft(feedbackId, email);
        setNftInfo({ status: res.status, token_id: res.token_id, explorer_asset: res.explorer_asset, explorer_tx: res.explorer_tx, need_opt_in: (res as any)?.need_opt_in ?? null });
        startNftPolling(feedbackId, null);
        return;
      }
      setNftFlow('minting');
      let res;
      const decodeJwt = (t?: string | null) => {
        if (!t) return null as null | Record<string, any>;
        try {
          const parts = t.split('.');
          if (parts.length < 2) return null;
          const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const pad = b64.padEnd(b64.length + (4 - (b64.length % 4)) % 4, '=');
          const json = atob(pad);
          return JSON.parse(json) as Record<string, any>;
        } catch { return null; }
      };
      const claims = decodeJwt(jwt);
      const claimAddr = typeof claims?.wallet_address === 'string' ? claims.wallet_address : (typeof claims?.address === 'string' ? claims.address : null);
      try {
        if (!claimAddr) {
          // If JWT lacks wallet address claims, prefer legacy email-based mint
          const email = getAuthedEmail();
          if (!email) throw new Error('Missing email for legacy mint fallback');
          res = await feedbackApi.mintNft(feedbackId, email);
        } else {
          res = await nftApi.mint(feedbackId, jwt, { address, email: getAuthedEmail() || undefined });
        }
      } catch (e: any) {
        // Fallback to legacy endpoint that keys off user email header if direct mint rejects
        const email = getAuthedEmail();
        if (!email) throw e;
        res = await feedbackApi.mintNft(feedbackId, email);
      }
      setNftInfo({ status: res.status, token_id: res.token_id, explorer_asset: res.explorer_asset, explorer_tx: res.explorer_tx, need_opt_in: (res as any)?.need_opt_in ?? null });
      try {
        const sNow = String(res.status || '').toUpperCase();
        if (sNow === 'MINTED' || sNow === 'TRANSFERRED') {
          if (!mintDialogHasAutoOpened && !mintDialogDismissed) {
            setMintDialogOpen(true);
            setMintDialogHasAutoOpened(true);
            if (res?.token_id && !nftImageUrl) { try { void loadNftMedia(res.token_id as any); } catch {} }
          }
          if (!nftLoggedRef.current) {
            nftLoggedRef.current = true;
            try {
              await nftLogApi.logMint({
                nft_proof_id: Number(res.nft_proof_id ?? feedbackId),
                feedback_id: feedbackId!,
                status: res.status,
                token_id: res.token_id,
                tx_hash: res.tx_hash,
                chain: res.chain,
                explorer_asset: res.explorer_asset,
                explorer_tx: res.explorer_tx,
                minted_at: res.minted_at,
                error_code: res.error_code,
              });
            } catch {}
          }
        }
      } catch {}
      // Only start polling if we are NOT already minted/transferred
      const sFinal = String((res as any)?.status || '').toUpperCase();
      if (sFinal !== 'MINTED' && sFinal !== 'TRANSFERRED') {
        startNftPolling(feedbackId, jwt);
      }
    } catch (e) {
      setNftFlow('error');
      try { console.error('[ui] nft claim failed', e); } catch {}
      toast({ title: 'NFT claim failed', description: 'We could not complete your NFT claim. Please retry. If it persists, reconnect your Pera Wallet.', variant: 'destructive' });
    }
  };

  const handleTransferNft = async () => {
    try {
      const fid = feedbackId;
      const jwt = walletJwt;
      const tokenId = nftInfo?.token_id as any;
      if (!fid || !jwt || !tokenId) return;
      await nftApi.transfer(tokenId, jwt);
      startNftPolling(fid, jwt);
    } catch (e) {
      try { console.error('[ui] nft transfer failed', e); } catch {}
      toast({ title: 'Transfer failed', description: 'NFT transfer could not be completed. Please retry in a moment.', variant: 'destructive' });
    }
  };

  const getAuthedWallet = (): string | null => {
    try {
      const w = (privyUser as any)?.wallet?.address || (privyUser as any)?.embeddedWallet?.address || null;
      if (w) return String(w);
    } catch {}
    try {
      const raw = localStorage.getItem('auth_user_v1');
      if (!raw) return null;
      const u = JSON.parse(raw);
      const w = (u && typeof u.wallet_address === 'string') ? u.wallet_address : null;
      return w || null;
    } catch { return null; }
  };

  const syncFeedbackEdge = async (payload: Record<string, unknown>) => {
    try {
      await supabase.functions.invoke('sync-feedback', { body: payload });
    } catch {}
  };

  const syncVerificationEdge = async (payload: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('sync-verification', { body: payload });
    if (error) throw error;
    return data;
  };

  // Compute readiness and reveal feedback entry
  const feedbackHasLinks = !!(oscalLinks?.directory_url || oscalLinks?.directory_cid || oscalLinks?.component_definition || oscalLinks?.assessment_plan || oscalLinks?.assessment_results || oscalLinks?.poam);
  const feedbackIsCompleted = String((summary as any)?.overall_status || '').toLowerCase() === 'completed' || verificationStatus === 'verified';
  const feedbackReady = feedbackIsCompleted && feedbackHasLinks;

  useEffect(() => {
    try {
      if (feedbackReady && feedbackStep === 'hidden') {
        setFeedbackStep('stars');
      }
    } catch {}
  }, [feedbackReady]);

  const handleStarClick = (r: number) => {
    setFeedbackRating(r);
  };

  const handleSubmitDetails = async () => {
    if (!feedbackRating) return;
    const email = getAuthedEmail();
    if (!email) { toast({ title: 'Sign in required', description: 'Please sign in to leave feedback.', variant: 'destructive' }); return; }
    try {
      setFeedbackBusy(true);
      const capped = (feedbackComment || '').slice(0, 280);
      const newFeedback = await feedbackApi.create({
        report_id: null,
        nps_rating: feedbackNps ?? null,
        comment: capped ? `${capped}\n[ref:${artifactHash || ''}]` : `[ref:${artifactHash || ''}]`,
        source: 'modal',
        rating: feedbackRating,
      }, email);
      setFeedbackId(newFeedback.id);
      // Mirror into Supabase (Edge Function)
      await syncFeedbackEdge({
        id: newFeedback.id,
        feedback_user_id: (newFeedback as any)?.user_id ?? null,
        rating: feedbackRating,
        nps_rating: feedbackNps ?? null,
        comment: capped,
        source: 'modal',
        artifact_hash: artifactHash || null,
        user_email: email,
        wallet_address: getAuthedWallet(),
      });
      if ((feedbackRating ?? 0) > 3) setFeedbackStep('consent');
      else { setFeedbackStep('done'); toast({ title: 'Feedback submitted', description: 'Thank you!' }); }
    } catch (e) {
      try { console.error('[ui] feedback submit failed', e); } catch {}
      toast({ title: 'Submit failed', description: 'We could not submit your feedback. Please try again.', variant: 'destructive' });
    } finally {
      setFeedbackBusy(false);
    }
  };

  const handleConsent = async (consent: boolean) => {
    if (!feedbackId) { setFeedbackStep('done'); return; }
    const email = getAuthedEmail();
    if (!email) { setFeedbackStep('done'); return; }
    try {
      setFeedbackBusy(true);
      await feedbackApi.consent(feedbackId, Boolean(consent), email);
      // Mirror consent into Supabase
      await syncFeedbackEdge({
        id: feedbackId,
        consent: Boolean(consent),
        rating: feedbackRating,
        nps_rating: feedbackNps ?? null,
        comment: (feedbackComment || '').slice(0, 280),
        source: 'modal',
        user_email: email,
        wallet_address: getAuthedWallet(),
        artifact_hash: artifactHash || null,
      });
      setFeedbackStep('done');
      toast({ title: 'Saved', description: consent ? 'Thanks for consenting.' : 'Saved.' });
    } catch (e) {
      try { console.error('[ui] consent save failed', e); } catch {}
      toast({ title: 'Consent failed', description: 'We could not save your consent. Please try again.', variant: 'destructive' });
    } finally {
      setFeedbackBusy(false);
    }
  };

  // Shared util: copy text and notify
  const copyToClipboard = async (label: string, value?: string | null) => {
    try {
      if (!value) return;
      await navigator.clipboard.writeText(value);
      toast({ title: 'Copied', description: `${label} copied to clipboard` });
    } catch (e) {
      try { console.error('[ui] copy failed', e); } catch {}
      toast({ title: 'Copy failed', description: 'Could not copy to clipboard. Please try again.', variant: 'destructive' });
    }
  };

  // Removed deprecated seedResultsFromRequest; server-side /results is unavailable

  // Smooth progress ticker utilities
  const stopProgressTicker = () => {
    if (progressTickerRef.current) {
      window.clearInterval(progressTickerRef.current);
      progressTickerRef.current = null;
    }
  };
  const startProgressTicker = (p1Ceil: number = 60, p1Ms: number = 43000, p2Ceil: number = 85, p2Ms: number = 30000) => {
    stopProgressTicker();
    // initialize config and reset start timestamp
    progressConfigRef.current = { p1Ceil: p1Ceil ?? 60, p1Ms: p1Ms ?? 43000, p2Ceil: p2Ceil ?? 85, p2Ms: p2Ms ?? 30000, startTs: Date.now() };
    progressTargetRef.current = 0;
    // Single ticker that eases toward the max of phase target and summary target
    progressTickerRef.current = window.setInterval(() => {
      const now = Date.now();
      const { p1Ceil: C1, p1Ms: T1, p2Ceil: C2, p2Ms: T2, startTs } = progressConfigRef.current;
      const elapsed = Math.max(0, now - (startTs || now));
      // Quadratic ease-out helper
      const easeOut = (t: number) => 1 - Math.pow(1 - t, 2);
      let phaseTarget = 0;
      if (elapsed <= T1) {
        const t = easeOut(Math.min(1, elapsed / T1));
        phaseTarget = C1 * t;
      } else {
        const t2 = easeOut(Math.min(1, (elapsed - T1) / Math.max(1, T2)));
        phaseTarget = C1 + (C2 - C1) * t2;
      }
      const combinedTarget = Math.max(phaseTarget, progressTargetRef.current || 0);
      setAnalysisProgress((prev) => {
        if (combinedTarget <= prev) return prev;
        // Move smoothly toward target; smaller when close, larger when far
        const gap = combinedTarget - prev;
        // Slightly larger easing and floor on very small gaps
        const step = Math.max(0.25, Math.min(1.5, gap * 0.12));
        let next = Math.min(combinedTarget, prev + step);
        let rounded = Math.round(next);
        // Ensure we don't stall due to rounding (e.g., 96.2 rounding to 96 repeatedly)
        if (rounded === prev && combinedTarget > prev) {
          // Nudge at least +1 when we still have headroom
          rounded = Math.min(100, prev + 1);
        }
        return rounded;
      });
    }, 300) as any;
  };

  // Cleanup ticker on unmount
  useEffect(() => {
    return () => {
      stopProgressTicker();
      if (summaryRef.current) { window.clearTimeout(summaryRef.current); summaryRef.current = null; }
      if (nftPollRef.current) { window.clearTimeout(nftPollRef.current); nftPollRef.current = null; }
    };
  }, []);

  useEffect(() => {
    try {
      const t = localStorage.getItem('wallet_jwt');
      if (t) setWalletJwt(t);
    } catch {}
  }, []);

  // Removed unused helpers: seedLinksFromReports, deriveDirFromFileUrl

  // Attempt a single immediate /reports fetch after kickoff to render per-file links fast
  const attemptReportsOnce = async (hash: string | null) => {
    if (!hash) return;
    // Ignore if a newer run has started
    if (activeArtifactRef.current && activeArtifactRef.current !== hash) return;
    if (reportsAttemptedForArtifactRef.current === hash) return;
    reportsAttemptedForArtifactRef.current = hash;
    reportsAttemptCountRef.current += 1;
    try {
      const rep = await verificationApi.reports(hash);
      const prefer: any = (rep as any)?.bundle || (rep as any)?.verified || (rep as any)?.initial;
      const dir = prefer?.directory_url || (prefer?.directory_cid ? `https://gateway.pinata.cloud/ipfs/${prefer.directory_cid}` : null);
      if (dir) {
        const baseDir = dir.endsWith('/') ? dir : `${dir}/`;
        // Only show the standard bundle file links derived from the selected directory
        setOscalLinks({
          directory_url: dir,
          component_definition: resolveUrl('component-definition.json', baseDir),
          assessment_plan: resolveUrl('assessment-plan.json', baseDir),
          assessment_results: resolveUrl('assessment-results.json', baseDir),
          poam: resolveUrl('poam.json', baseDir),
          system_security_plan: resolveUrl('system-security-plan.json', baseDir),
        });
        setReportsUnavailable(null);
        if (findingsLoadedForRef.current !== hash && !findingsLoadingRef.current) {
          await loadFindings(hash);
        }
      }
    } catch {
      // 404 or transient errors are treated as "not ready yet"; keep showing bundle link
    }
  };

  // Poll verification summary to pick up directory_url quickly and update tx info
  const startSummaryPolling = (hash: string | null) => {
    if (!hash) return;
    // Clear any prior
    if (summaryRef.current) { window.clearTimeout(summaryRef.current); summaryRef.current = null; }
    noUrlCompletedRef.current = 0;
    summarySlowModeRef.current = false;
    summarySlowTickRef.current = 0;
    const loop = async () => {
      try {
        // If this poller is stale for a previous run, stop immediately
        if (activeArtifactRef.current && activeArtifactRef.current !== hash) {
          return;
        }
        const s = await verificationApi.summary(hash);
        // Ignore if a newer run started since this request was sent
        if (activeArtifactRef.current && activeArtifactRef.current !== hash) {
          return;
        }
        // If the summary belongs to a different request than this run, do not hard-stop.
        // We still allow OSCAL links and scores to surface for this artifact hash.
        // Update tx/link state opportunistically
        setStatusData((prev: any) => ({
          ...(prev || {}),
          registry_app_id: s?.chain?.registry_app_id ?? prev?.registry_app_id,
          registry_tx_id: s?.chain?.registry_tx_id ?? prev?.registry_tx_id,
          registry_tx_url: s?.chain?.registry_tx_url ?? prev?.registry_tx_url,
          oracle_tx_id: s?.chain?.oracle_tx_id ?? prev?.oracle_tx_id,
          oracle_tx_url: s?.chain?.oracle_tx_url ?? prev?.oracle_tx_url,
        }));
        // removed request-scoped id handling
        setSummary(s as any);
        // Update smooth progress target from summary; do not stop ticker here
        // Reflect overall status directly in the banner for accurate state, independent of directory_url
        try {
          const ov = String((s as any)?.overall_status || '').toLowerCase();
          if (ov === 'completed') setVerificationStatus('verified');
          else if (ov === 'failed') setVerificationStatus('failed');
          else setVerificationStatus('pending');
        } catch {}
        // If Summary includes score and control counts, surface them early (accept number or string)
        try {
          const ai: any = (s as any)?.ai || {};
          const toNum = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(String(v).replace('%', '')) : null));
          const toInt = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseInt(v, 10) : null));
          const stepsArrRaw: any[] = Array.isArray((s as any)?.steps) ? (s as any)?.steps : [];
          // Exclude registry_update and oracle_submit from visual progress calculation per UX request
          const stepsArr: any[] = stepsArrRaw.filter((st: any) => {
            const nm = String(st?.name || '').toLowerCase();
            return nm !== 'registry_update' && nm !== 'oracle_submit';
          });
          const aiStep = stepsArr.find((st: any) => String(st?.name || '').toLowerCase().includes('ai') && String(st?.name || '').toLowerCase().includes('analysis')) || null;
          const earlyScore = (
            toNum(ai.score) ??
            toNum((s as any)?.score) ??
            toNum((s as any)?.results?.score) ??
            toNum((s as any)?.overall?.score) ??
            toNum(aiStep?.score)
          );
          if (earlyScore !== null && !Number.isNaN(earlyScore)) setComplianceScore(earlyScore);
          const p = toInt(
            ai.controls_passed ??
            (s as any)?.results?.controls_passed ??
            (s as any)?.overall?.passed ??
            aiStep?.controls_passed
          );
          const f = toInt(
            ai.controls_failed ??
            (s as any)?.results?.controls_failed ??
            (s as any)?.overall?.failed ??
            aiStep?.controls_failed
          );
          if (p !== null && !Number.isNaN(p)) setControlsPassed(p);
          if (f !== null && !Number.isNaN(f)) setControlsFailed(f);

          // Compute dynamic progress from steps and keep the progress bar visible while running
          try {
            let progressPct = 0;
            if (Array.isArray(stepsArr) && stepsArr.length > 0) {
              const total = stepsArr.length;
              const norm = (v: any) => String(v || '').toLowerCase();
              const doneCount = stepsArr.filter((st: any) => ['done', 'completed', 'success'].includes(norm(st?.status))).length;
              const runningCount = stepsArr.filter((st: any) => /running|in[-_ ]?progress/.test(norm(st?.status))).length;
              progressPct = Math.round(((doneCount + 0.5 * runningCount) / total) * 100);
            } else {
              // Fallback heuristic if steps not provided
              progressPct = (earlyScore !== null ? 70 : 30);
              if (oscalLinks?.directory_url) progressPct = Math.max(progressPct, 85);
            }
            const overall = String((s as any)?.overall_status || '').toLowerCase();
            // As soon as we have a score, drive progress to 100
            if (earlyScore !== null && !Number.isNaN(earlyScore)) {
              progressPct = 100;
            }
            if (overall === 'completed' || overall === 'failed') progressPct = 100;
            // Feed target for the smooth ticker; avoid regressions
            progressTargetRef.current = Math.max(progressTargetRef.current || 0, Math.min(progressPct, 100));
          } catch {}
        } catch {}
        // Prefer bundle -> verified -> initial URLs; handle multiple shapes and CID-only cases
        let dirUrl: string | null = null;
        const os = (s as any)?.oscal || {};
        const pick = (...vals: Array<any>) => vals.find((v) => typeof v === 'string' && v);
        // Prefer bundle over verified, then initial
        dirUrl = os?.bundle_url || os?.verified_url || os?.initial_url || null;
        if (!dirUrl) {
          const cid = pick(
            os.bundle_cid,
            os.verified_cid,
            os.initial_cid,
            os.bundle?.cid,
            os.verified?.cid,
            os.initial?.cid,
          );
          if (cid) dirUrl = `https://gateway.pinata.cloud/ipfs/${cid}`;
        }
        if (dirUrl) {
          const baseDir = dirUrl.endsWith('/') ? dirUrl : `${dirUrl}/`;
          setOscalLinks({
            directory_url: dirUrl,
            component_definition: resolveUrl('component-definition.json', baseDir),
            assessment_plan: resolveUrl('assessment-plan.json', baseDir),
            assessment_results: resolveUrl('assessment-results.json', baseDir),
            poam: resolveUrl('poam.json', baseDir),
            system_security_plan: resolveUrl('system-security-plan.json', baseDir),
          });
          setReportsUnavailable(null);
          // If summary is completed and we have a directory URL, reflect Verified state visually
          try {
            const ov = String((s as any)?.overall_status || '').toLowerCase();
            if (['completed','success','verified','done'].includes(ov)) setVerificationStatus('verified');
          } catch {}
          // Findings loading removed in simplified flow
        }
        // Decide whether to stop polling
        // Stop when completed/failed and we have a directory URL, OR when links and score are present with high progress
        const overallNowRaw = String((s as any)?.overall_status || '').toLowerCase();
        const isCompleted = ['completed','success','verified','done'].includes(overallNowRaw);
        const isFailed = overallNowRaw === 'failed';
        const completeOrFailed = isCompleted || isFailed;
        const hasScoreNow = (complianceScore !== null) || (typeof (s as any)?.ai?.score !== 'undefined');
        const hasDirNow = !!dirUrl || !!oscalLinks?.directory_url;
        // On terminal state, update the verification run once per artifact hash
        try {
          if (completeOrFailed) {
            const reqId = (s as any)?.request_id || verificationRequestIdRef.current;
            // Always allow a final 'failed' override even if we previously marked completed early
            if (reqId && (runSyncDoneForHashRef.current !== (hash || null) || isFailed)) {
              const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
              await syncVerificationEdge({
                user_email: getAuthedEmail(),
                wallet_address: getAuthedWallet(),
                artifact_id: artifactId,
                artifact_hash: hash,
                verification_request_id: reqId,
                status: (isCompleted ? 'completed' : 'failed'),
                compliance_profile: selectedProfileName,
                score: (typeof (s as any)?.ai?.score === 'number' ? (s as any).ai.score : complianceScore ?? undefined),
                controls_passed: (typeof (s as any)?.ai?.controls_passed === 'number' ? (s as any).ai.controls_passed : controlsPassed ?? undefined),
                controls_failed: (typeof (s as any)?.ai?.controls_failed === 'number' ? (s as any).ai.controls_failed : controlsFailed ?? undefined),
                oscal: {
                  directory_url: dirUrl || oscalLinks?.directory_url || null,
                  component_definition: (dirUrl ? resolveUrl('component-definition.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.component_definition) || null,
                  assessment_plan: (dirUrl ? resolveUrl('assessment-plan.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.assessment_plan) || null,
                  assessment_results: (dirUrl ? resolveUrl('assessment-results.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.assessment_results) || null,
                  poam: (dirUrl ? resolveUrl('poam.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.poam) || null,
                  system_security_plan: (dirUrl ? resolveUrl('system-security-plan.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.system_security_plan) || null,
                },
                chain: {
                  registry_tx_url: (s as any)?.chain?.registry_tx_url ?? statusData?.registry_tx_url ?? null,
                  registry_tx_id: (s as any)?.chain?.registry_tx_id ?? statusData?.registry_tx_id ?? null,
                  oracle_tx_url: (s as any)?.chain?.oracle_tx_url ?? statusData?.oracle_tx_url ?? null,
                  oracle_tx_id: (s as any)?.chain?.oracle_tx_id ?? statusData?.oracle_tx_id ?? null,
                },
              });
              runSyncDoneForHashRef.current = hash || null;
            }
          }
        } catch {}
        // Early finalize: as soon as we have score, mark completed once and write metrics (sets verified_at via Edge Fn)
        try {
          if (!completeOrFailed && hasScoreNow) {
            const reqId2 = (s as any)?.request_id || verificationRequestIdRef.current;
            if (reqId2 && metricsSyncDoneForHashRef.current !== (hash || null)) {
              const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
              await syncVerificationEdge({
                user_email: getAuthedEmail(),
                wallet_address: getAuthedWallet(),
                artifact_id: artifactId,
                artifact_hash: hash,
                verification_request_id: reqId2,
                status: 'completed',
                compliance_profile: selectedProfileName,
                score: (typeof (s as any)?.ai?.score === 'number' ? (s as any).ai.score : complianceScore ?? undefined),
                controls_passed: (typeof (s as any)?.ai?.controls_passed === 'number' ? (s as any).ai.controls_passed : controlsPassed ?? undefined),
                controls_failed: (typeof (s as any)?.ai?.controls_failed === 'number' ? (s as any).ai.controls_failed : controlsFailed ?? undefined),
                oscal: {
                  directory_url: dirUrl || oscalLinks?.directory_url || null,
                  component_definition: (dirUrl ? resolveUrl('component-definition.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.component_definition) || null,
                  assessment_plan: (dirUrl ? resolveUrl('assessment-plan.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.assessment_plan) || null,
                  assessment_results: (dirUrl ? resolveUrl('assessment-results.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.assessment_results) || null,
                  poam: (dirUrl ? resolveUrl('poam.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.poam) || null,
                  system_security_plan: (dirUrl ? resolveUrl('system-security-plan.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.system_security_plan) || null,
                },
                chain: {
                  registry_tx_url: (s as any)?.chain?.registry_tx_url ?? statusData?.registry_tx_url ?? null,
                  registry_tx_id: (s as any)?.chain?.registry_tx_id ?? statusData?.registry_tx_id ?? null,
                  oracle_tx_url: (s as any)?.chain?.oracle_tx_url ?? statusData?.oracle_tx_url ?? null,
                  oracle_tx_id: (s as any)?.chain?.oracle_tx_id ?? statusData?.oracle_tx_id ?? null,
                },
              });
              // Visually complete immediately
              try {
                progressTargetRef.current = 100;
                setAnalysisProgress(100);
              } catch {}
              try { setVerificationStatus('verified'); } catch {}
              try { stopProgressTicker(); } catch {}
              try { setIsAnalyzing(false); } catch {}
              metricsSyncDoneForHashRef.current = hash || null;
            }
          }
        } catch {}
        // Fast-complete: if we have both score and directory links, finalize as completed immediately
        try {
          if (!completeOrFailed && hasScoreNow && hasDirNow) {
            const reqId3 = (s as any)?.request_id || verificationRequestIdRef.current;
            if (reqId3 && runSyncDoneForHashRef.current !== (hash || null)) {
              const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
              await syncVerificationEdge({
                user_email: getAuthedEmail(),
                wallet_address: getAuthedWallet(),
                artifact_id: artifactId,
                artifact_hash: hash,
                verification_request_id: reqId3,
                status: 'completed',
                compliance_profile: selectedProfileName,
                score: (typeof (s as any)?.ai?.score === 'number' ? (s as any).ai.score : complianceScore ?? undefined),
                controls_passed: (typeof (s as any)?.ai?.controls_passed === 'number' ? (s as any).ai.controls_passed : controlsPassed ?? undefined),
                controls_failed: (typeof (s as any)?.ai?.controls_failed === 'number' ? (s as any).ai.controls_failed : controlsFailed ?? undefined),
                oscal: {
                  directory_url: dirUrl || oscalLinks?.directory_url || null,
                  component_definition: (dirUrl ? resolveUrl('component-definition.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.component_definition) || null,
                  assessment_plan: (dirUrl ? resolveUrl('assessment-plan.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.assessment_plan) || null,
                  assessment_results: (dirUrl ? resolveUrl('assessment-results.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.assessment_results) || null,
                  poam: (dirUrl ? resolveUrl('poam.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.poam) || null,
                  system_security_plan: (dirUrl ? resolveUrl('system-security-plan.json', (dirUrl.endsWith('/') ? dirUrl : dirUrl + '/')) : oscalLinks?.system_security_plan) || null,
                },
                chain: {
                  registry_tx_url: (s as any)?.chain?.registry_tx_url ?? statusData?.registry_tx_url ?? null,
                  registry_tx_id: (s as any)?.chain?.registry_tx_id ?? statusData?.registry_tx_id ?? null,
                  oracle_tx_url: (s as any)?.chain?.oracle_tx_url ?? statusData?.oracle_tx_url ?? null,
                  oracle_tx_id: (s as any)?.chain?.oracle_tx_id ?? statusData?.oracle_tx_id ?? null,
                },
              });
              runSyncDoneForHashRef.current = hash || null;
            }
          }
        } catch {}
        // If we have both links and score, show Verified independent of on-chain pending steps
        if (!completeOrFailed && hasScoreNow && hasDirNow) {
          setVerificationStatus('verified');
        }
        // Shift to slow polling if we have both score and directory but overall is not yet completed/failed
        if (!completeOrFailed && hasScoreNow && hasDirNow) {
          summarySlowModeRef.current = true;
        }
        // Estimate progress once more for early stop check (safe if steps missing)
        let progressForStop = analysisProgress;
        try {
          const stepsArr2Raw: any[] = Array.isArray((s as any)?.steps) ? (s as any)?.steps : [];
          const stepsArr2: any[] = stepsArr2Raw.filter((st: any) => {
            const nm = String(st?.name || '').toLowerCase();
            return nm !== 'registry_update' && nm !== 'oracle_submit';
          });
          if (stepsArr2.length > 0) {
            const norm = (v: any) => String(v || '').toLowerCase();
            const doneCount2 = stepsArr2.filter((st: any) => ['done', 'completed', 'success'].includes(norm(st?.status))).length;
            const runningCount2 = stepsArr2.filter((st: any) => /running|in[-_ ]?progress/.test(norm(st?.status))).length;
            progressForStop = Math.round(((doneCount2 + 0.5 * runningCount2) / stepsArr2.length) * 100);
          }
        } catch {}
        // Stop immediately when verification has completed/failed and we have links
        if (completeOrFailed && hasDirNow) {
          try { setIsAnalyzing(false); } catch {}
          stopProgressTicker();
          summaryRef.current = null;
          return;
        }
        // Otherwise, if we are in slow mode and have ticked several times, auto-stop to avoid spam
        if (summarySlowModeRef.current && summarySlowTickRef.current >= 5) {
          try { setIsAnalyzing(false); } catch {}
          stopProgressTicker();
          summaryRef.current = null;
          try {
            const mailto = createSupportMailto('Results discovery', 'Results unavailable', new Error('summary polling timed out without verified directory'), { artifact_hash: hash });
            toast({
              title: 'Results unavailable',
              description: (
                <span>
                  We could not retrieve report links yet. Please try again shortly. If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
                </span>
              ),
            });
          } catch {}
          return;
        }
      } catch {}
      // If a newer run started, don't reschedule this loop
      if (activeArtifactRef.current && activeArtifactRef.current !== hash) {
        return;
      }
      // Choose delay based on mode and increment slow ticks when applicable
      const delay = summarySlowModeRef.current ? 12000 : 2500;
      if (summarySlowModeRef.current) {
        summarySlowTickRef.current += 1;
      }
      summaryRef.current = window.setTimeout(loop, delay) as any;
    };
    summaryRef.current = window.setTimeout(loop, 0) as any;
  };

  // Download all verification files using request_id download links
  const downloadAllVerificationFiles = async () => {
    try {
      // Use existing links in state only. Do not call /reports here to avoid repeated requests.
      const links = oscalLinks;
      if (!links) {
        toast({ title: 'No files available', description: 'Report links not available yet. Please wait for reports to publish.', variant: 'destructive' });
        return;
      }
      const items: Array<{ url?: string; name: string }> = [
        { url: links.component_definition, name: 'component-definition.json' },
        { url: links.assessment_plan, name: 'assessment-plan.json' },
        { url: links.assessment_results, name: 'assessment-results.json' },
        { url: links.poam, name: 'poam.json' },
      ];
      const toDownload = items.filter((i) => !!i.url) as Array<{ url: string; name: string }>;
      if (toDownload.length === 0) {
        toast({ title: 'No files available', description: 'Report file links not present in backend response', variant: 'destructive' });
        return;
      }
      const pending = toast({ title: 'Downloading files…', description: `Fetching ${toDownload.length} file(s). This may take a moment.` });
      const successes: string[] = [];
      const failures: string[] = [];
      for (const file of toDownload) {
        try {
          await downloadUrlAs(file.url, file.name);
          successes.push(file.name);
        } catch {
          failures.push(file.name);
        }
      }
      if (successes.length) {
        pending.update({ title: 'Download complete', description: `${successes.length} file(s) downloaded${failures.length ? `, ${failures.length} failed` : ''}` } as any);
      } else {
        toast({ title: 'Download failed', description: `All downloads failed (${failures.join(', ')})`, variant: 'destructive' });
      }
    } catch (e) {
      try { console.error('[ui] download failed', e); } catch {}
      toast({ title: 'Download failed', description: 'We could not download the files. Please check your connection and try again.', variant: 'destructive' });
    }
  };

  // Try to discover JSON files by fetching the directory index page and scraping anchor hrefs
  const discoverJsonFromIndex = async (dirUrl: string): Promise<string[]> => {
    const list: string[] = [];
    try {
      const gateways = alternateGateways(normalizeToHttpGateway(dirUrl));
      for (const gw of [dirUrl, ...gateways]) {
        try {
          const u = gw.endsWith('/') ? gw : gw + '/';
          // Fetch via backend proxy to avoid CORS blocks on HTML index
          const res = await fetch(toProxy(u));
          if (!res.ok) continue;
          const html = await res.text();
          // crude anchor href extraction
          const hrefs = Array.from(html.matchAll(/href\s*=\s*"([^"]+)"/gi)).map((m) => m[1]);
          for (const h of hrefs) {
            // Only consider .json files
            if (!/\.json(\?|#|$)/i.test(h)) continue;
            // Build absolute URL
            const abs = resolveUrl(h, u);
            list.push(abs);
          }
          if (list.length) break;
        } catch {}
      }
    } catch {}
    // Prioritize likely results filenames first
    const scored = list
      .map((url) => {
        const name = url.toLowerCase();
        let score = 0;
        if (name.includes('assessment') && name.includes('result')) score += 5;
        if (name.includes('oscal')) score += 2;
        if (name.endsWith('.json')) score += 1;
        return { url, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.url);
    try { console.debug('[ui] discovered json from index', { dirUrl, found: scored }); } catch {}
    return scored;
  };

  // Download helpers
  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  const downloadUrlAs = async (url: string, filename: string) => {
    url = normalizeToHttpGateway(url);
    // Try proxy first
    const tryFetch = async (u: string) => fetch(u, { mode: 'cors' as RequestMode });
    const tryAndSave = async (u: string) => {
      const res = await tryFetch(u);
      if (!res.ok) return false;
      const b = await res.blob();
      saveBlob(b, filename);
      return true;
    };

    const proxy = toProxy(url);
    if (!proxy.endsWith('/')) {
      try {
        const ok = await tryAndSave(proxy);
        if (ok) return;
      } catch {}
    }

    // Fall back to direct original URL
    try {
      const ok = await tryAndSave(url);
      if (ok) return;
    } catch {}

    // Try alternate gateways derived from the original
    try {
      const alts = alternateGateways(url);
      for (const a of alts) {
        try {
          const ok = await tryAndSave(a);
          if (ok) return;
        } catch {}
      }
    } catch {}

    throw new Error(`Failed to fetch ${filename}`);
  };

  // Convert a public IPFS gateway URL into our backend proxy URL
  const toProxy = (url: string) => {
    try {
      const m = url.match(/https?:\/\/[^/]+\/ipfs\/([^/]+)(?:\/(.*))?/);
      if (m) {
        const cid = m[1];
        const rest = m[2] || '';
        // When no path is provided, keep trailing slash so FastAPI matches empty path
        return rest
          ? `${BASE_URL}/api/v1/ipfs/fetch/${cid}/${rest}`
          : `${BASE_URL}/api/v1/ipfs/fetch/${cid}/`;
      }
    } catch {}
    return url;
  };

  // Normalize ipfs:// or bare CID to an HTTP gateway URL
  const normalizeToHttpGateway = (u: string) => {
    try {
      if (!u) return u as any;
      const isHttp = /^https?:\/\//i.test(u);
      const isIpfs = /^ipfs:\/\//i.test(u);
      if (isIpfs) {
        const rest = u.replace(/^ipfs:\/\//i, '');
        return `https://ipfs.io/ipfs/${rest}`;
      }
      if (!isHttp) {
        // Treat as CID if alphanumeric and long enough
        if (/^[a-zA-Z0-9]+$/.test(u) && u.length > 40) {
          return `https://ipfs.io/ipfs/${u}/`;
        }
      }
      // Already http(s)
      return u;
    } catch {
      return u as any;
    }
  };

  // Resolve possibly relative URL against a base directory URL
  const resolveUrl = (maybeUrl: string, base?: string) => {
    try {
      // Absolute
      if (/^https?:\/\//i.test(maybeUrl)) return maybeUrl;
      if (/^ipfs:\/\//i.test(maybeUrl)) return normalizeToHttpGateway(maybeUrl);
      if (base) {
        const u = new URL(maybeUrl, base);
        return u.toString();
      }
    } catch {}
    return maybeUrl;
  };

  // Given an IPFS HTTP URL, produce equivalents on other common gateways
  const alternateGateways = (u: string) => {
    try {
      const url = new URL(u);
      const path = url.pathname.startsWith('/ipfs/') ? url.pathname : `/ipfs${url.pathname}`;
      const cidAndRest = path.replace(/^\/ipfs\//, '');
      const parts = cidAndRest.split('/');
      const cid = parts.shift();
      const rest = parts.join('/');
      if (!cid) return [u];
      const withRest = rest ? `/${rest}` : '';
      return [
        `https://cloudflare-ipfs.com/ipfs/${cid}${withRest}`,
        `https://ipfs.io/ipfs/${cid}${withRest}`,
        `https://gateway.pinata.cloud/ipfs/${cid}${withRest}`,
      ];
    } catch {
      return [u];
    }
  };


  // Using local default profile list; backend profile/baseline endpoints are disabled in this environment.
  useEffect(() => {
    setProfiles(FALLBACK_PROFILES);
    setComplianceStandard('default');
    setUsedFallback(true);
    try { console.debug('[ui] profiles: using local default only'); } catch {}
  }, []);

  // Removed reportsReady effect

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      setArtifactDetails(null);
      try {
        const tip = describeFileSizeTip(file);
        if (tip) toast({ title: 'Heads up', description: tip });
      } catch {}
      // Silent detection and gentle correction (non-blocking)
      try {
        const extJson = /\.json$/i.test(file.name) || /json/i.test(file.type);
        const extXml = /\.xml$/i.test(file.name);
        if (extJson || extXml) {
          const text = await file.text();
          const det = detectArtifactKind({ text, filename: file.name });
          showKindMismatchToast(det);
        }
      } catch {}
      try {
        if (artifactKind === 'oscal') {
          const raw = await file.text();
          let obj: any;
          try { obj = JSON.parse(raw); } catch {
            toast({ title: 'Invalid OSCAL JSON', description: 'Please upload a valid OSCAL JSON document.', variant: 'destructive' });
            return;
          }
          const modelType = oscalModel || inferOscalModelType(obj);
          const title = extractOscalTitle(obj);
          let imp: any;
          try {
            imp = await oscalApi.import({ oscal_json: obj, artifact_type: modelType, title, description: '' } as any);
          } catch (ie: any) {
            toast({ title: 'Import failed', description: 'We could not import the OSCAL document.', variant: 'destructive' });
            return;
          }
          const aid = (imp as any)?.artifact_id || (imp as any)?.id || null;
          if (!aid) { toast({ title: 'Import failed', description: 'No artifact id returned.', variant: 'destructive' }); return; }
          setArtifactId(aid);
          setUploadedFile(file);
          try {
            const det = await oscalApi.artifact(aid);
            setArtifactDetails(det);
          } catch {}
          toast({ title: 'OSCAL imported', description: `${title}` });
          return;
        }
        try { console.debug('[ui] file selected', { name: file.name, size: file.size, type: file.type }); } catch {}
        const res = await artifactsApi.upload(file);
        setArtifactId(res.artifact_id);
        setArtifactHash(res.artifact_hash);
        // Reset OSCAL assessment panel state for new artifact
        setShowOscalAssessmentPanel(false);
        setOscalAssessmentId(null);
        // Fetch parsed artifact details for richer UI context
        try {
          const det = await artifactsApi.details(res.artifact_id);
          setArtifactDetails(det);
          // Refresh artifact hash from details to avoid stale hashes
          if (det?.hash && typeof det.hash === 'string') {
            setArtifactHash(det.hash);
            activeArtifactRef.current = det.hash;
          }
        } catch (e) {
          try { console.warn('[ui] artifact details fetch failed', e); } catch {}
        }
        try { console.debug('[ui] upload success', { artifact_id: res.artifact_id, artifact_hash: res.artifact_hash, filename: res.filename, type: res.type }); } catch {}
        toast({ title: 'Artifact parsed', description: `${res.filename} • ${res.type}` });
      } catch (e: any) {
        try { console.error('[ui] upload failed', e); } catch {}
        // Offer format guidance for common issues
        const name = (file?.name || '').toLowerCase();
        const looksJson = name.endsWith('.json') || file.type === 'application/json';
        const looksText = /^text\//i.test(file.type);
        const guidance = looksJson || looksText
          ? undefined
          : 'Supported formats: SBOM (JSON/CycloneDX) or Smart Contract source.';
        const mailto = createSupportMailto('Artifact upload', 'Upload failed', e, { filename: file?.name, size: file?.size });
        const text = guidance ? 'We could not upload your file. ' + guidance : 'We could not upload your file.';
        toast({
          title: 'Upload failed',
          description: (
            <span>
              {text} If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
            </span>
          ),
          variant: 'destructive',
        });
      }
    }
  };

  const handlePasteUpload = async () => {
    try {
      const raw = pasteJson.trim();
      if (!raw) {
        toast({ title: 'Empty input', description: 'Paste a valid SBOM JSON or Smart Contract source', variant: 'destructive' });
        return;
      }
      if (artifactKind === 'oscal') {
        let obj: any;
        try { obj = JSON.parse(raw); } catch {
          toast({ title: 'Invalid OSCAL JSON', description: 'Please paste a valid OSCAL JSON document.', variant: 'destructive' });
          return;
        }
        const modelType = oscalModel || inferOscalModelType(obj);
        const title = extractOscalTitle(obj);
        let imp: any;
        try {
          imp = await oscalApi.import({ oscal_json: obj, artifact_type: modelType, title, description: '' } as any);
        } catch {
          toast({ title: 'Import failed', description: 'We could not import the OSCAL document.', variant: 'destructive' });
          return;
        }
        const aid = (imp as any)?.artifact_id || (imp as any)?.id || null;
        if (!aid) { toast({ title: 'Import failed', description: 'No artifact id returned.', variant: 'destructive' }); return; }
        setArtifactId(aid);
        // Use specific filename based on OSCAL model type
        const oscalFilenames: Record<string, string> = {
          'component-definition': 'pasted-component-definition.json',
          'ssp': 'pasted-system-security-plan.json',
          'sar': 'pasted-assessment-results.json',
          'poam': 'pasted-plan-of-action.json',
        };
        const oscalFilename = oscalFilenames[modelType] || `pasted-${modelType}.json`;
        setUploadedFile(new File([raw], oscalFilename, { type: 'application/json' }));
        try {
          const det = await oscalApi.artifact(aid);
          setArtifactDetails(det);
        } catch {}
        toast({ title: 'OSCAL imported', description: `${title}` });
        return;
      }
      let file: File | null = null;
      let parsedAsJson = false;

      // First try to parse as JSON (SBOM)
      try {
        const obj = JSON.parse(raw);
        parsedAsJson = true;
        try { console.debug('[ui] paste validated as JSON', { size: raw.length, keys: Object.keys(obj).slice(0, 10) }); } catch {}
        const jsonStr = JSON.stringify(obj);
        file = new File([jsonStr], 'pasted-sbom.json', { type: 'application/json' });
      } catch {
        // If not JSON, try to detect smart contract source
        const looksLikeContract = /pragma\s+solidity\b/i.test(raw) || /\bcontract\s+[A-Za-z_][A-Za-z0-9_]*/.test(raw);
        if (looksLikeContract) {
          try { console.debug('[ui] paste detected as smart contract source'); } catch {}
          file = new File([raw], 'pasted-smart-contract.txt', { type: 'text/plain' });
        } else {
          const desc = explainPasteUnsupported(raw);
          toast({ title: 'Unsupported input', description: desc, variant: 'destructive' });
          return;
        }
      }

      if (!file) {
        toast({ title: 'Paste failed', description: 'Could not prepare file from pasted content', variant: 'destructive' });
        return;
      }

      setUploadedFile(file);
      setArtifactDetails(null);
      let res: any;
      try {
        res = await artifactsApi.upload(file);
      } catch (e) {
        try { console.error('[ui] paste upload->artifact upload failed', e); } catch {}
        const mailto = createSupportMailto('Artifact upload', 'Upload failed (from paste)', e, {});
        toast({
          title: 'Upload failed',
          description: (
            <span>
              We could not upload your pasted content. If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
            </span>
          ),
          variant: 'destructive',
        });
        return;
      }
      setArtifactId(res.artifact_id);
      setArtifactHash(res.artifact_hash);
      // Reset OSCAL assessment panel state for new artifact
      setShowOscalAssessmentPanel(false);
      setOscalAssessmentId(null);
      // Fetch parsed artifact details for richer UI context
      try {
        const det = await artifactsApi.details(res.artifact_id);
        setArtifactDetails(det);
        if (det?.hash && typeof det.hash === 'string') {
          setArtifactHash(det.hash);
          activeArtifactRef.current = det.hash;
        }
      } catch (e) {
        try { console.warn('[ui] artifact details fetch failed (paste)', e); } catch {}
      }
      try { console.debug('[ui] paste upload success', { artifact_id: res.artifact_id, artifact_hash: res.artifact_hash }); } catch {}
      toast({ title: `Artifact parsed (pasted ${parsedAsJson ? 'JSON' : 'Smart Contract'})`, description: `${res.filename} • ${res.type}` });
    } catch (e: any) {
      try { console.error('[ui] paste upload failed', e); } catch {}
      toast({ title: 'Paste upload failed', description: 'We could not process the pasted content. Please ensure it is valid JSON or smart contract source and try again.', variant: 'destructive' });
    }
  };

  const toRawGithubUrl = (u: string): string | null => {
    try {
      const parsed = new URL(u);
      const host = parsed.host.toLowerCase();
      if (host === 'raw.githubusercontent.com') return u;
      if (host.endsWith('github.com')) {
        // Expecting URL like /<user>/<repo>/blob/<branch>/path/to/file
        const parts = parsed.pathname.split('/').filter(Boolean);
        const blobIdx = parts.indexOf('blob');
        if (blobIdx >= 0 && parts.length > blobIdx + 1) {
          const user = parts[0];
          const repo = parts[1];
          const branch = parts[blobIdx + 1];
          const rest = parts.slice(blobIdx + 2).join('/');
          return `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${rest}`;
        }
      }
      return null;
    } catch {
      return null;
    }
  };

  const handleGithubUpload = async () => {
    try {
      const rawInput = (githubUrl || '').trim();
      if (!rawInput) { toast({ title: 'Empty URL', description: 'Paste a GitHub repo or file URL', variant: 'destructive' }); return; }

      // First, try to treat input as a repo (owner/repo or full URL)
      const repo = parseGithubRepo(rawInput);
      if (repo) {
        const { owner, repo: repoName, ref } = repo;
        let sbom: any;
        let t0 = Date.now();
        try { console.debug('[ui] calling gh-senti sbom', { owner, repo: repoName }); } catch {}
        try {
          sbom = await ghSentiApi.sbom(owner, repoName, ref);
          if (typeof sbom === 'string') {
            try { sbom = JSON.parse(sbom); } catch {}
          }
        } catch (err: any) {
          const friendly = explainGhSentiError(`${owner}/${repoName}`, err);
          const mailto = createSupportMailto('GitHub SBOM fetch', friendly.title, err, { repo: `${owner}/${repoName}` });
          toast({
            title: friendly.title,
            description: (
              <span>
                {friendly.description} If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
              </span>
            ),
            variant: 'destructive',
          });
          return;
        }
        try {
          console.debug('[ui] gh-senti sbom ok', { owner, repo: repoName, ms: Date.now() - t0, hasComponents: Array.isArray((sbom as any)?.components), hasDeps: Array.isArray((sbom as any)?.dependencies) });
          console.debug('[ui] gh-senti sbom shape', { type: typeof sbom, keys: sbom && typeof sbom === 'object' ? Object.keys(sbom).slice(0, 8) : null, hasPackages: Array.isArray((sbom as any)?.packages), package_count: (sbom as any)?.package_count });
          const detK = detectArtifactKind({ obj: sbom });
          showKindMismatchToast(detK);
        } catch {}
        const isLikelySbom = (o: any) => {
          try {
            if (!o || typeof o !== 'object') return false;
            if (Array.isArray((o as any).components) || Array.isArray((o as any).dependencies)) return true;
            // Accept gh-senti style outputs
            if (Array.isArray((o as any).packages) || typeof (o as any).package_count === 'number') return true;
            if (typeof (o as any).bomFormat === 'string' || typeof (o as any).specVersion === 'string') return true;
            if ((o as any).metadata && ((o as any).metadata.component || (o as any).metadata.tools)) return true;
            return false;
          } catch { return false; }
        };
        if (!isLikelySbom(sbom)) {
          const friendly = explainGhSentiError(`${owner}/${repoName}`, new Error('No SBOM content detected'));
          toast({ title: friendly.title, description: friendly.description, variant: 'destructive' });
          return;
        }
        const jsonStr = JSON.stringify(sbom, null, 2);
        const fileName = `${owner}-${repoName}-sbom.json`;
        const file = new File([jsonStr], fileName, { type: 'application/json' });

        setUploadedFile(file);
        setArtifactDetails(null);
        let up: any;
        try {
          up = await artifactsApi.upload(file);
        } catch (e) {
          try { console.error('[ui] github upload->artifact upload failed', e); } catch {}
          const mailto = createSupportMailto('Artifact upload', 'Upload failed (from GitHub)', e, { filename: fileName });
          toast({
            title: 'Upload failed',
            description: (
              <span>
                We could not upload the fetched file. If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
              </span>
            ),
            variant: 'destructive',
          });
          return;
        }
        setArtifactId(up.artifact_id);
        setArtifactHash(up.artifact_hash);
        try {
          const det = await artifactsApi.details(up.artifact_id);
          setArtifactDetails(det);
          if (det?.hash && typeof det.hash === 'string') {
            setArtifactHash(det.hash);
            activeArtifactRef.current = det.hash;
          }
        } catch {}
        toast({ title: 'SBOM fetched from GitHub', description: `${owner}/${repoName} • ${up.type}` });
        return;
      }

      // Otherwise, treat as a direct file URL (convert github.com to raw where possible)
      let raw = rawInput;
      if (/^https?:\/\//i.test(rawInput)) {
        try {
          const parsed = new URL(rawInput);
          if (parsed.host.toLowerCase().endsWith('github.com')) {
            const maybe = toRawGithubUrl(rawInput);
            if (maybe) raw = maybe;
          }
        } catch {}
      }

      let res: Response | null = null;
      try {
        res = await fetch(raw, { cache: 'no-store' });
      } catch (e) {
        const tryConv = toRawGithubUrl(rawInput);
        if (tryConv && tryConv !== raw) {
          try { res = await fetch(tryConv, { cache: 'no-store' }); raw = tryConv; } catch {}
        }
      }
      if (!res || !res.ok) {
        const desc = explainGithubFileFetchError(res?.status ?? 0, res?.statusText || 'Network error', rawInput);
        toast({ title: 'File fetch failed', description: desc, variant: 'destructive' });
        return;
      }
      const ct = res.headers.get('content-type') || '';
      const text = await res.text();
      if (!text) { toast({ title: 'Empty file', description: 'Remote file was empty', variant: 'destructive' }); return; }

      let name = 'github-artifact';
      try { name = decodeURIComponent(raw.split('/').pop() || 'github-artifact'); } catch {}
      let file: File | null = null;
      try {
        if (ct.includes('application/json') || (/^\s*[{\[]/.test(text))) {
          const jsonObj = JSON.parse(text);
          // Silent detection for GitHub direct JSON
          try { const detK = detectArtifactKind({ obj: jsonObj, text }); showKindMismatchToast(detK); } catch {}
          const jsonStr = JSON.stringify(jsonObj);
          file = new File([jsonStr], name.endsWith('.json') ? name : `${name}.json`, { type: 'application/json' });
        } else {
          file = new File([text], name, { type: 'text/plain' });
        }
      } catch (e) {
        file = new File([text], name, { type: 'text/plain' });
      }

      if (!file) { toast({ title: 'Prepare failed', description: 'Could not prepare file from GitHub content', variant: 'destructive' }); return; }

      setUploadedFile(file);
      setArtifactDetails(null);
      let up: any;
      try {
        up = await artifactsApi.upload(file);
      } catch (e) {
        try { console.error('[ui] github direct file->artifact upload failed', e); } catch {}
        const mailto = createSupportMailto('Artifact upload', 'Upload failed (from GitHub file)', e, { name });
        toast({
          title: 'Upload failed',
          description: (
            <span>
              We could not upload the fetched file. If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
            </span>
          ),
          variant: 'destructive',
        });
        return;
      }
      setArtifactId(up.artifact_id);
      setArtifactHash(up.artifact_hash);
      try {
        const det = await artifactsApi.details(up.artifact_id);
        setArtifactDetails(det);
        if (det?.hash && typeof det.hash === 'string') {
          setArtifactHash(det.hash);
          activeArtifactRef.current = det.hash;
        }
      } catch {}
      toast({ title: 'Artifact parsed', description: `${up.filename} • ${up.type}` });
    } catch (e: any) {
      try { console.error('[ui] github upload failed', e); } catch {}
      toast({ title: 'GitHub fetch/upload failed', description: 'We could not fetch or upload the file. Use the Raw URL for GitHub files or try again.', variant: 'destructive' });
    }
  };

  const startAnalysis = async () => {
    if (!artifactId || !complianceStandard) {
      toast({
        title: "Missing requirements",
        description: "Please upload and parse an artifact, and select a profile",
        variant: "destructive",
      });
      return;
    }

    setIsAnalyzing(true);
    setAnalysisProgress(0);
    // Begin a smooth progress ticker immediately at kickoff: 0→60 in ~43s, then toward 85%
    startProgressTicker();
    // Reset report/link and computed state for this run
    setOscalLinks(null);
    setSummary(null);
    setReportsUnavailable(null);
    noUrlCompletedRef.current = 0;
    setComplianceScore(null);
    setControlsPassed(null);
    setControlsFailed(null);
    setFindings([]);
    findingsLoadedForRef.current = null;
    findingsLoadingRef.current = false;
    // Reset sync refs for a fresh run
    verificationRequestIdRef.current = null;
    runSyncDoneForHashRef.current = null;
    metricsSyncDoneForHashRef.current = null;
    reportsAttemptedForArtifactRef.current = null;
    reportsAttemptCountRef.current = 0;

    // Phase 1: immediately upsert a 'pending' verification run in DB on button click
    {
      const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
      const phase1Hash: string | null = artifactHash;
      if (phase1Hash) {
        let phase1Ok = false;
        try {
          const r1 = await syncVerificationEdge({
            user_email: getAuthedEmail(),
            wallet_address: getAuthedWallet(),
            artifact_id: artifactId,
            artifact_hash: phase1Hash,
            verification_request_id: null,
            status: 'pending',
            compliance_profile: selectedProfileName,
          });
          phase1Ok = (r1 as any)?.ok !== false;
        } catch (e: any) {
          const fe = explainEdgeInvokeError(e);
          if (fe.critical) toast({ title: fe.title, description: fe.description, variant: 'destructive' });
          else toast({ title: fe.title, description: fe.description });
        }
        if (!phase1Ok) {
          try {
            const r2 = await syncVerificationEdge({
              user_email: getAuthedEmail(),
              wallet_address: getAuthedWallet(),
              artifact_id: artifactId,
              artifact_hash: phase1Hash,
              verification_request_id: phase1Hash,
              status: 'pending',
              compliance_profile: selectedProfileName,
            });
            const ok2 = (r2 as any)?.ok !== false;
            if (ok2) toast({ title: 'Verification initialized', description: 'Phase 1 recorded (provisional id)' });
          } catch (e2: any) {
            const fe2 = explainEdgeInvokeError(e2);
            if (fe2.critical) toast({ title: fe2.title, description: fe2.description, variant: 'destructive' });
            else toast({ title: fe2.title, description: fe2.description });
          }
        } else {
          toast({ title: 'Verification initialized', description: 'Phase 1 recorded in DB' });
        }
      }
    }

    if (artifactKind === 'oscal') {
      try {
        console.debug('[oscal] Starting assessment with:', { artifact_id: artifactId, framework: 'NIST-800-53' });
        const r = await oscalApi.assess({ artifact_id: artifactId, framework: 'NIST-800-53' });
        console.debug('[oscal] Assessment response:', r);
        const assessId = (r as any)?.assessment_id || (r as any)?.id || null;
        if (!assessId) { throw new Error('No assessment id'); }
        const poll = async () => {
          try {
            const st = await oscalApi.assessmentStatus(assessId);
            const prog = typeof (st as any)?.progress === 'number' ? (st as any).progress : undefined;
            if (typeof prog === 'number' && Number.isFinite(prog)) setAnalysisProgress(Math.max(0, Math.min(100, prog)));
            const s = String((st as any)?.status || '').toLowerCase();
            if (s === 'completed' || s === 'failed' || s === 'error') {
              setVerificationStatus(s === 'completed' ? 'verified' : 'failed');
              try {
                const sar = await oscalApi.sar(assessId);
                let findingsArr: any[] = [];
                try {
                  const f = await oscalApi.sarFindings(assessId);
                  findingsArr = Array.isArray((f as any)?.findings) ? (f as any).findings : (Array.isArray((f as any)?.items) ? (f as any).items : (Array.isArray(f) ? f : []));
                } catch {}
                setFindings(findingsArr);
                const root: any = (sar as any)?.results || sar || {};
                const toNum = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(String(v).replace('%','')) : null));
                const toInt = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseInt(v, 10) : null));
                const score = toNum(root?.score ?? root?.overall?.score);
                const passed = toInt(root?.controls_passed ?? root?.overall?.passed);
                const failed = toInt(root?.controls_failed ?? root?.overall?.failed);
                if (score !== null && !Number.isNaN(score)) setComplianceScore(score);
                if (passed !== null && !Number.isNaN(passed)) setControlsPassed(passed);
                if (failed !== null && !Number.isNaN(failed)) setControlsFailed(failed);
              } catch {}
              setIsAnalyzing(false);
              toast({ title: s === 'completed' ? 'Assessment completed' : 'Assessment finished', description: s === 'completed' ? 'Results are ready.' : 'Assessment ended with failure; report data is shown if available.', ...(s === 'completed' ? {} : { variant: 'destructive' }) } as any);
              return;
            }
          } catch {}
          window.setTimeout(poll, 2500);
        };
        setVerificationStatus('pending');
        window.setTimeout(poll, 0);
      } catch (e: any) {
        setIsAnalyzing(false);
        setVerificationStatus('failed');
        // Log detailed error for debugging
        console.error('[oscal] Assessment start failed:', e);
        const errorMsg = e?.message || String(e) || 'Unknown error';
        toast({
          title: 'Assessment start failed',
          description: `Error: ${errorMsg.slice(0, 200)}`,
          variant: 'destructive'
        });
      }
      return;
    }

    try {
      // Kick off full blockchain integration and capture authoritative ids
      try { console.debug('[ui] startAnalysis', { artifactId, profile: complianceStandard, skipOracle }); } catch {}
      const res = await verificationApi.submitByArtifact(artifactId, complianceStandard, skipOracle);
      try { console.debug('[ui] verification started', { response: res }); } catch {}
      if (res?.artifact_hash) {
        setArtifactHash(res.artifact_hash);
        activeArtifactRef.current = res.artifact_hash;
      }
      // Persist a pending verification run in Supabase via Edge Function
      try {
        if (!verificationRequestIdRef.current) {
          verificationRequestIdRef.current = (res as any)?.request_id || null;
        }
        const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
        await syncVerificationEdge({
          user_email: getAuthedEmail(),
          wallet_address: getAuthedWallet(),
          artifact_id: artifactId,
          artifact_hash: (res as any)?.artifact_hash || artifactHash,
          verification_request_id: verificationRequestIdRef.current,
          status: 'in_progress',
          compliance_profile: selectedProfileName,
        });
      } catch {}
      // removed request-scoped id handling
      // If backend already returns OSCAL URLs on submit, seed directory immediately (and derive file links)
      const dirFromSubmit = (res as any)?.oscal_bundle_url || (res as any)?.oscal_url || (res as any)?.oscal?.bundle_url || (res as any)?.oscal?.verified_url || (res as any)?.oscal?.initial_url;
      if (typeof dirFromSubmit === 'string' && dirFromSubmit) {
        const baseDir = dirFromSubmit.endsWith('/') ? dirFromSubmit : `${dirFromSubmit}/`;
        setOscalLinks({
          directory_url: dirFromSubmit,
          component_definition: resolveUrl('component-definition.json', baseDir),
          assessment_plan: resolveUrl('assessment-plan.json', baseDir),
          assessment_results: resolveUrl('assessment-results.json', baseDir),
          poam: resolveUrl('poam.json', baseDir),
        });
        try { if (!findingsLoadingRef.current) await loadFindings(res?.artifact_hash || artifactHash || null); } catch {}
        try {
          const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
          await syncVerificationEdge({
            user_email: getAuthedEmail(),
            wallet_address: getAuthedWallet(),
            artifact_id: artifactId,
            artifact_hash: (res as any)?.artifact_hash || artifactHash,
            verification_request_id: verificationRequestIdRef.current,
            status: 'in_progress',
            compliance_profile: selectedProfileName,
            oscal: {
              directory_url: dirFromSubmit,
              component_definition: resolveUrl('component-definition.json', baseDir),
              assessment_plan: resolveUrl('assessment-plan.json', baseDir),
              assessment_results: resolveUrl('assessment-results.json', baseDir),
              poam: resolveUrl('poam.json', baseDir),
            },
            chain: {
              registry_tx_url: (res as any)?.registry_tx_url ?? null,
              registry_tx_id: (res as any)?.registry_tx_id ?? null,
              oracle_tx_url: (res as any)?.oracle_tx_url ?? null,
              oracle_tx_id: (res as any)?.oracle_tx_id ?? null,
            },
          });
        } catch {}
      } else if ((res as any)?.oscal_bundle_cid || (res as any)?.oscal_cid || (res as any)?.oscal?.bundle_cid || (res as any)?.oscal?.verified_cid || (res as any)?.oscal?.initial_cid) {
        const cid = (res as any)?.oscal_bundle_cid || (res as any)?.oscal_cid || (res as any)?.oscal?.bundle_cid || (res as any)?.oscal?.verified_cid || (res as any)?.oscal?.initial_cid;
        const dirUrl = `https://gateway.pinata.cloud/ipfs/${cid}`;
        const baseDir = dirUrl.endsWith('/') ? dirUrl : `${dirUrl}/`;
        setOscalLinks({
          directory_url: dirUrl,
          component_definition: resolveUrl('component-definition.json', baseDir),
          assessment_plan: resolveUrl('assessment-plan.json', baseDir),
          assessment_results: resolveUrl('assessment-results.json', baseDir),
          poam: resolveUrl('poam.json', baseDir),
        });
        try { if (!findingsLoadingRef.current) await loadFindings(res?.artifact_hash || artifactHash || null); } catch {}
        try {
          const selectedProfileName = (profiles.find((p) => p.id === complianceStandard)?.name) || complianceStandard;
          await syncVerificationEdge({
            user_email: getAuthedEmail(),
            wallet_address: getAuthedWallet(),
            artifact_id: artifactId,
            artifact_hash: (res as any)?.artifact_hash || artifactHash,
            verification_request_id: verificationRequestIdRef.current,
            status: 'in_progress',
            compliance_profile: selectedProfileName,
            oscal: {
              directory_url: dirUrl,
              component_definition: resolveUrl('component-definition.json', baseDir),
              assessment_plan: resolveUrl('assessment-plan.json', baseDir),
              assessment_results: resolveUrl('assessment-results.json', baseDir),
              poam: resolveUrl('poam.json', baseDir),
            },
            chain: {
              registry_tx_url: (res as any)?.registry_tx_url ?? null,
              registry_tx_id: (res as any)?.registry_tx_id ?? null,
              oracle_tx_url: (res as any)?.oracle_tx_url ?? null,
              oracle_tx_id: (res as any)?.oracle_tx_id ?? null,
            },
          });
        } catch {}
      }
      // If the backend returns an early compliance score, show it immediately
      try {
        const cs = (res as any)?.compliance_score;
        if (typeof cs === 'number' && Number.isFinite(cs)) setComplianceScore(cs);
      } catch {}
      // Seed status data so UI can link out immediately
      setStatusData((prev: any) => ({
        ...(prev || {}),
        registry_app_id: res?.registry_app_id ?? prev?.registry_app_id,
        registry_tx_id: res?.registry_tx_id ?? prev?.registry_tx_id,
        registry_tx_url: (res as any)?.registry_tx_url ?? (prev as any)?.registry_tx_url,
        oracle_tx_id: res?.oracle_tx_id ?? prev?.oracle_tx_id,
        oracle_tx_url: (res as any)?.oracle_tx_url ?? (prev as any)?.oracle_tx_url,
      }));

      // Determine the artifact hash to poll: prefer kickoff → details(current artifact) → fallback previous
      let pollHash = res?.artifact_hash || null;
      if (!pollHash) {
        try {
          const det2 = await artifactsApi.details(artifactId);
          if (det2?.hash) {
            pollHash = det2.hash;
            setArtifactHash(det2.hash);
            activeArtifactRef.current = det2.hash;
          }
        } catch {}
      }
      if (!pollHash) pollHash = artifactHash; // last resort
      // Try a single /reports fetch shortly after kickoff to populate per-file links
      try {
        const h = pollHash || null;
        if (h) {
          window.setTimeout(() => { void attemptReportsOnce(h); }, 1200);
        }
      } catch {}
      // Begin summary polling; progress and completion will be driven by summary updates
      setVerificationStatus('pending');
      // Start summary polling; findings will be fetched once directory_url appears in summary
      try { startSummaryPolling(pollHash || null); } catch {}
      toast({ title: 'Verification started', description: 'Processing: AI → IPFS → Algorand. Reports will appear automatically.' });
    } catch (e: any) {
      setIsAnalyzing(false);
      setVerificationStatus('failed');
      try { console.error('[ui] startAnalysis failed', e); } catch {}
      const friendly = explainSubmitError(e);
      const mailto = createSupportMailto('Verification submission', friendly.title, e, { artifact_id: artifactId, profile: complianceStandard });
      toast({
        title: friendly.title,
        description: (
          <span>
            {friendly.description} If this persists, <a className="underline" href={mailto} target="_blank" rel="noopener noreferrer">contact support</a>.
          </span>
        ),
        variant: 'destructive',
      });
    }
  };

  const loadFindings = async (hash?: string | null) => {
    const h = hash || artifactHash;
    if (!h) return;
    // Ignore if a newer run is active
    if (activeArtifactRef.current && activeArtifactRef.current !== h) return;
    if (findingsLoadingRef.current) return;
    try {
      try { console.debug('[ui] loadFindings begin', { artifactHash: h }); } catch {}
      findingsLoadingRef.current = true;
      // If we already have directory_url from summary, use it directly and avoid reports 404 loops
      let effectiveLinks = oscalLinks && oscalLinks.directory_url ? oscalLinks : null;
      if (!effectiveLinks) {
        // No directory yet — let summary polling supply it; avoid spamming /reports 404s
        return;
      }
      // Build robust candidate list for findings JSON
      const baseDir = effectiveLinks.directory_url?.endsWith('/') ? effectiveLinks.directory_url : `${effectiveLinks.directory_url || ''}/`;
      const baseCandidates = [
        effectiveLinks.assessment_results ? resolveUrl(effectiveLinks.assessment_results, baseDir) : null,
        resolveUrl('assessment-results.json', baseDir),
        resolveUrl('assessment_results.json', baseDir),
        resolveUrl('results.json', baseDir),
        // Common OSCAL naming variants
        resolveUrl('oscal-assessment-results.json', baseDir),
        resolveUrl('oscal_assessment-results.json', baseDir),
        resolveUrl('oscal_assessment_results.json', baseDir),
        // Common subfolder patterns
        resolveUrl('json/assessment-results.json', baseDir),
        resolveUrl('json/assessment_results.json', baseDir),
        resolveUrl('json/results.json', baseDir),
        resolveUrl('results/assessment-results.json', baseDir),
        resolveUrl('results/assessment_results.json', baseDir),
        resolveUrl('oscal/assessment-results.json', baseDir),
        resolveUrl('oscal/assessment_results.json', baseDir),
        resolveUrl('oscal/oscal-assessment-results.json', baseDir),
      ].filter(Boolean) as string[];
      // Expand across multiple gateways for each base candidate
      const candidates: string[] = [];
      for (const c of baseCandidates) {
        const alts = alternateGateways(c);
        // Keep original first, then alternates without duplicates
        const set = new Set([c, ...alts]);
        candidates.push(...Array.from(set));
      }
      try { console.debug('[ui] findings candidate urls', { candidates }); } catch {}

      let data: any = null;
      let lastError: any = null;
      for (const cand of candidates) {
        // Skip bare directory URLs (end with '/'), they won't be JSON files
        if (cand.endsWith('/')) {
          try { console.debug('[ui] skip directory url for findings', { url: cand }); } catch {}
          continue;
        }
        try { console.debug('[ui] findings json url', { jsonUrl: cand }); } catch {}
        try {
          // First try via proxy (to avoid CORS/429)
          const proxyUrl = toProxy(cand);
          if (proxyUrl.endsWith('/')) {
            try { console.debug('[ui] skip proxy directory url for findings', { url: proxyUrl }); } catch {}
          } else {
            const r = await fetch(proxyUrl, { headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
            if (r.ok) {
              const ct = r.headers.get('content-type') || '';
              if (ct.includes('application/json')) {
                data = await r.json();
              } else {
                // Not JSON, try next candidate
                try { console.debug('[ui] non-json content for findings (proxy)', { ct, url: proxyUrl }); } catch {}
                data = null;
              }
              break;
            } else {
              // If proxy returns a non-OK status (e.g., 404), immediately try direct gateway fetch
              try {
                const r2 = await fetch(cand, { mode: 'cors' as RequestMode, headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
                if (r2.ok) {
                  const ct2 = r2.headers.get('content-type') || '';
                  if (ct2.includes('application/json')) {
                    data = await r2.json();
                  } else {
                    try { console.debug('[ui] non-json content for findings (direct after proxy non-ok)', { ct: ct2, url: cand }); } catch {}
                    data = null;
                  }
                  break;
                } else {
                  lastError = new Error(`HTTP ${r.status} proxy, then HTTP ${r2.status} direct`);
                }
              } catch (e3) {
                // direct fetch threw; record and move on to next candidate
                lastError = e3;
              }
            }
          }
        } catch (e) {
          // Proxy blocked (e.g., CORS). Try direct gateway fetch as a fallback.
          try {
            const r2 = await fetch(cand, { mode: 'cors' as RequestMode, headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
            if (r2.ok) {
              const ct2 = r2.headers.get('content-type') || '';
              if (ct2.includes('application/json')) {
                data = await r2.json();
              } else {
                try { console.debug('[ui] non-json content for findings (direct)', { ct: ct2, url: cand }); } catch {}
                data = null;
              }
              break;
            } else {
              lastError = new Error(`HTTP ${r2.status}`);
            }
          } catch (e2) {
            lastError = e2;
          }
        }
      }
      if (!data) {
        // Nothing found yet; retry briefly while backend/gateway propagates
        window.setTimeout(() => { void loadFindings(h); }, 2500);
        return;
      }
      // Extract results flexibly
      const results = data.results || data;
      const f: any[] = Array.isArray(results.findings) ? results.findings : [];
      setFindings(f);
      const toNum = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(String(v).replace('%', '')) : null));
      const toInt = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseInt(v, 10) : null));
      const score = toNum(results.score ?? results?.overall?.score);
      const passed = toInt(results.controls_passed ?? results?.overall?.passed);
      const failed = toInt(results.controls_failed ?? results?.overall?.failed);
      if (score !== null && !Number.isNaN(score)) setComplianceScore(score);
      if (passed !== null && !Number.isNaN(passed)) setControlsPassed(passed);
      if (failed !== null && !Number.isNaN(failed)) setControlsFailed(failed);
      // Estimate read time from findings content (200 words/min)
      try {
        const texts: string[] = [];
        if (Array.isArray(f)) {
          for (const it of f) {
            if (it?.description) texts.push(String(it.description));
            if (it?.title) texts.push(String(it.title));
          }
        }
        const all = texts.join(' ');
        const words = all.trim().split(/\s+/).filter(Boolean).length;
        const mins = Math.max(1, Math.ceil(words / 200));
        setReadMinutes(mins || 1);
      } catch {}
      try { console.debug('[ui] loadFindings ok', { findings: f.length, score: results.score, passed: results.controls_passed, failed: results.controls_failed }); } catch {}
      // Only mark ready if still the active run
      if (!activeArtifactRef.current || activeArtifactRef.current === h) {
        findingsLoadedForRef.current = h;
      }
    } catch (err) {
      // Silent failure; user can still download via links
      try { console.error('[ui] loadFindings error', err); } catch {}
    } finally {
      findingsLoadingRef.current = false;
    }
  };

  const downloadOSCALReports = async () => {
    if (!oscalLinks) {
      toast({ title: 'No reports yet', description: 'Reports will be available once verification completes', variant: 'destructive' });
      return;
    }
    const baseDir = (oscalLinks?.directory_url || '').endsWith('/') ? (oscalLinks?.directory_url || '') : `${oscalLinks?.directory_url || ''}/`;
    const derived = {
      component_definition: oscalLinks.component_definition || (baseDir ? resolveUrl('component-definition.json', baseDir) : undefined),
      assessment_plan: oscalLinks.assessment_plan || (baseDir ? resolveUrl('assessment-plan.json', baseDir) : undefined),
      assessment_results: oscalLinks.assessment_results || (baseDir ? resolveUrl('assessment-results.json', baseDir) : undefined),
      poam: oscalLinks.poam || (baseDir ? resolveUrl('poam.json', baseDir) : undefined),
    } as const;
    const items: Array<{ url?: string; name: string }> = [
      { url: derived.component_definition, name: 'component-definition.json' },
      { url: derived.assessment_plan, name: 'assessment-plan.json' },
      { url: derived.assessment_results, name: 'assessment-results.json' },
      { url: derived.poam, name: 'poam.json' },
    ];
    const toDownload = items.filter((i) => !!i.url) as Array<{ url: string; name: string }>;
    if (toDownload.length === 0) {
      toast({ title: 'Links unavailable', description: 'OSCAL links not returned by backend yet', variant: 'destructive' });
      return;
    }
    try {
      const pending = toast({ title: 'Downloading files…', description: `Fetching ${toDownload.length} OSCAL file(s). This may take a moment.` });
      const successes: string[] = [];
      const failures: string[] = [];
      for (const file of toDownload) {
        try {
          await downloadUrlAs(file.url, file.name);
          successes.push(file.name);
        } catch (e) {
          failures.push(file.name);
        }
      }
      if (successes.length > 0) {
        const desc = failures.length
          ? `${successes.length} downloaded, ${failures.length} failed (${failures.join(', ')})`
          : `${successes.length} OSCAL file(s) downloaded`;
        pending.update({ title: 'Download complete', description: desc } as any);
      } else {
        toast({ title: 'Download failed', description: `All downloads failed (${failures.join(', ')})`, variant: 'destructive' });
      }
    } catch (e) {
      try { console.error('[ui] download (batch) failed', e); } catch {}
      toast({ title: 'Download failed', description: 'We could not download the files. Please check your connection and try again.', variant: 'destructive' });
    }
  };

  const generatePdf = async (mode: 'download' | 'open') => {
    // Shared generator used by exportPdf and viewPdf
    try {
      const pendingToast = toast({
        title: mode === 'open' ? 'Opening report…' : 'Preparing download…',
        description: 'Generating PDF. This may take a few seconds.',
      });
      let pm: any | null = null;
      try {
        const pdfMakeMod = await import('pdfmake/build/pdfmake.js');
        pm = (pdfMakeMod as any)?.default || (pdfMakeMod as any);
        if (typeof window !== 'undefined') {
          (window as any).pdfMake = pm;
        }
        try {
          const pdfFontsMod = await import('pdfmake/build/vfs_fonts.js');
          const pf: any = (pdfFontsMod as any)?.default || (pdfFontsMod as any);
          const wpm: any = (typeof window !== 'undefined' ? (window as any).pdfMake : undefined);
          const fontsVfs = (wpm && wpm.vfs) || pf?.pdfMake?.vfs || pf?.vfs || pm?.vfs;
          if (fontsVfs) {
            pm.vfs = fontsVfs;
            if (wpm) wpm.vfs = fontsVfs;
          }
        } catch {}
      } catch {}

      // Removed VFS readiness toast

      // Require verified directory
      let verifiedDir: string | null = null;
      try {
        if (artifactHash) {
          const rep = await verificationApi.reports(artifactHash);
          verifiedDir = (rep as any)?.verified?.directory_url
            || ((rep as any)?.verified?.directory_cid ? `https://gateway.pinata.cloud/ipfs/${(rep as any)?.verified?.directory_cid}` : null);
        }
      } catch {}
      if (!verifiedDir) {
        toast({ title: 'Verified report unavailable', description: 'Verified directory not available yet. Please retry in a few seconds.', variant: 'destructive' });
        return;
      }
      const baseChoice = verifiedDir;
      const baseDir = baseChoice.endsWith('/') ? baseChoice : '';

      const fetchJson = async (url?: string) => {
        if (!url) return null;
        const tryUrls = [toProxy(url), url, ...alternateGateways(url)];
        for (const u of tryUrls) {
          try {
            if (u.endsWith('/')) continue;
            const r = await fetch(u, { headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
            if (!r.ok) continue;
            try { return await r.json(); } catch {
              try { const t = await r.text(); return JSON.parse(t); } catch {}
            }
          } catch {}
        }
        return null;
      };

      const fetchSingleFromVerified = async () => {
        const j1 = await fetchJson(baseChoice);
        if (j1) return { data: j1, url: baseChoice };
        if (baseDir) {
          const noSlash = baseChoice.slice(0, -1);
          const j2 = await fetchJson(noSlash);
          if (j2) return { data: j2, url: noSlash };
        }
        return null;
      };

      const single = await fetchSingleFromVerified();
      if (!single) {
        toast({ title: 'Verified report unavailable', description: 'Results JSON not found in the verified directory yet. Please retry shortly.', variant: 'destructive' });
        return;
      }

      const root = single.data || {};
      const resultsObj = root.results || root;
      const normNum = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(String(v).replace('%','')) : undefined));
      const scoreVal = normNum(resultsObj?.score) ?? (complianceScore ?? 0);
      const passedVal = normNum(resultsObj?.controls_passed) ?? 0;
      const failedVal = normNum(resultsObj?.controls_failed) ?? 0;
      const findingsArr: any[] = Array.isArray(resultsObj?.findings) ? resultsObj.findings : [];

      const sevColor = (sev: string) => { const s = String(sev || '').toLowerCase(); if (s === 'critical') return '#FEE2E2'; if (s === 'high') return '#FFEDD5'; if (s === 'medium') return '#FEF3C7'; if (s === 'low') return '#DCFCE7'; return '#F3F4F6'; };

      const findingsTableBody: any[] = [[
        { text: 'Controls', style: 'tableHeader' },
        { text: 'Severity', style: 'tableHeader' },
        { text: 'Description', style: 'tableHeader' },
        { text: 'Recommendation', style: 'tableHeader' },
      ]];
      findingsArr.slice(0, 200).forEach((f: any) => {
        const controlsRaw: string = String((f?.control_id || f?.control || f?.id || '—'));
        const controlsList = controlsRaw.split(',').map((s) => s.trim()).filter(Boolean);
        findingsTableBody.push([
          { text: controlsList.length ? controlsList.join(', ') : '—', margin: [0, 3, 0, 2] },
          { text: String(f?.severity || '—'), margin: [0, 3, 0, 2], fillColor: sevColor(String(f?.severity)) },
          { text: String(f?.description || '—'), margin: [0, 3, 0, 2] },
          { text: String(f?.recommendation || '—'), margin: [0, 3, 0, 2] },
        ]);
      });

      // Load logo from public and convert to data URL (cache in window to avoid refetch)
      let logoDataUrl: string | null = null;
      try {
        const cacheKey = '__cl_logo_dataurl';
        const w: any = (typeof window !== 'undefined' ? window : {}) as any;
        if (w[cacheKey]) {
          logoDataUrl = String(w[cacheKey]);
        } else {
          const r = await fetch('/Logo.png', { mode: 'cors' as RequestMode });
          if (r.ok) {
            const b = await r.blob();
            logoDataUrl = await new Promise<string>((resolve) => {
              try {
                const fr = new FileReader();
                fr.onload = () => resolve(String(fr.result || ''));
                fr.onerror = () => resolve('');
                fr.readAsDataURL(b);
              } catch {
                resolve('');
              }
            });
            if (logoDataUrl) w[cacheKey] = logoDataUrl;
          }
        }
      } catch {}

      const headerCell: any = logoDataUrl
        ? { columns: [ { image: 'brand', width: 24, margin: [0, 0, 8, 0] }, { text: 'CompliLedger Verification Report', style: 'h1' } ], columnGap: 8 }
        : { text: 'CompliLedger Verification Report', style: 'h1' };

      const headerBox: any = { table: { widths: ['*'], body: [[ headerCell ]] }, layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 10, paddingBottom: () => 10 }, fillColor: '#111827', margin: [0, 0, 0, 8] };
      const metaGrid: any = { table: { widths: ['auto', '*'], body: [ [{ text: 'Generated:', style: 'kvKey' }, { text: new Date().toLocaleString(), style: 'kvVal' }], ...(artifactHash ? [[{ text: 'Artifact:', style: 'kvKey' }, { text: artifactHash, style: 'kvVal' }]] : []), ...(baseChoice ? [[{ text: 'OSCAL Directory:', style: 'kvKey' }, { text: baseChoice, style: 'kvVal' }]] : []) ] }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 8] };
      const panel: any = { table: { widths: ['*', '*', '*'], body: [ [{ text: 'Score', style: 'panelKey' }, { text: 'Passed', style: 'panelKey' }, { text: 'Failed', style: 'panelKey' }], [{ text: `${scoreVal}%`, style: 'panelBig', color: '#10B981' }, { text: String(passedVal), style: 'panelBig', color: '#10B981' }, { text: String(failedVal), style: 'panelBig', color: '#EF4444' }] ] }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 12] };
      const findingsPanel: any = findingsTableBody.length > 1 ? { table: { headerRows: 1, widths: ['*', 70, '*', '*'], body: findingsTableBody }, layout: 'lightHorizontalLines', margin: [0, 6, 0, 0] } : { text: 'No findings available', margin: [0, 6, 0, 0] };

      const docDefinition: any = {
        pageSize: 'A4',
        pageMargins: [36, 36, 36, 36],
        footer: (currentPage: number, pageCount: number) => ({
          columns: [
            {
              columns: [
                logoDataUrl ? { image: 'brand', width: 16 } : { text: '•', margin: [0, 0, 0, 0] },
                { text: 'CompliLedger', style: 'footerBrand' },
              ],
              columnGap: 6,
              margin: [36, 0, 8, 0],
            },
            { text: `Page ${currentPage} of ${pageCount}`, alignment: 'right', style: 'footerText', margin: [0, 0, 36, 0] },
          ],
          margin: [0, 8, 0, 0],
        }),
        content: [
          headerBox,
          metaGrid,
          panel,
          { text: `Findings (${findingsArr.length})`, style: 'h2', margin: [0, 12, 0, 4] },
          findingsPanel,
        ],
        styles: {
          h1: { fontSize: 18, bold: true, color: '#F9FAFB' },
          h2: { fontSize: 14, bold: true, color: '#111827' },
          kvKey: { fontSize: 10, bold: true, color: '#374151', margin: [0, 2, 8, 2] },
          kvVal: { fontSize: 10, color: '#111827', margin: [0, 2, 0, 2] },
          panelKey: { fontSize: 10, bold: true, color: '#374151', margin: [0, 4, 0, 2] },
          panelBig: { fontSize: 20, bold: true, alignment: 'left', margin: [0, 2, 0, 4] },
          tableHeader: { bold: true, fillColor: '#F3F4F6', color: '#111827' },
          footerBrand: { fontSize: 9, color: '#6B7280' },
          footerText: { fontSize: 9, color: '#6B7280' },
        },
        defaultStyle: { font: 'Roboto' },
      };
      if (logoDataUrl) { (docDefinition as any).images = { brand: logoDataUrl }; }

      const filename = `CompliLedger_Verification_${artifactHash ? artifactHash.slice(0, 8) : 'report'}.pdf`;
      if (pm) {
        const maker: any = (typeof window !== 'undefined' && (window as any).pdfMake) ? (window as any).pdfMake : pm;
        const instance = maker.createPdf(docDefinition);
        if (mode === 'open') {
          try {
            instance.getBlob((blob: Blob) => {
              if (!blob) { toast({ title: 'Export failed', description: 'No PDF blob generated', variant: 'destructive' }); return; }
              const url = URL.createObjectURL(blob);
              const win = window.open(url, '_blank');
              if (!win) {
                toast({ title: 'Popup blocked', description: 'Allow popups or use Download the Report.', variant: 'destructive' });
              } else {
                pendingToast.update({ title: 'Report opened', description: 'PDF opened in a new tab' } as any);
              }
              setTimeout(() => URL.revokeObjectURL(url), 60000);
            });
          } catch (e) {
            try { console.error('[ui] export(pdf blob) failed', e); } catch {}
            toast({ title: 'Export failed', description: 'We could not export the PDF. Please try again.', variant: 'destructive' });
          }
        } else {
          try {
            instance.getBlob((blob: Blob) => {
              if (!blob) { toast({ title: 'Export failed', description: 'No PDF blob generated', variant: 'destructive' }); return; }
              saveBlob(blob, filename);
              pendingToast.update({ title: 'PDF exported', description: filename } as any);
            });
          } catch (e) {
            try { console.error('[ui] export(download) failed', e); } catch {}
            toast({ title: 'Export failed', description: 'We could not export the PDF. Please try again.', variant: 'destructive' });
          }
        }
      } else {
        try {
          const jsMod: any = await import('jspdf');
          const J = jsMod?.jsPDF || jsMod?.default || jsMod;
          const doc = new J();
          doc.setFontSize(16);
          doc.text('CompliLedger Verification Report', 14, 18);
          doc.setFontSize(11);
          let y = 26;
          const lines: string[] = [];
          lines.push(`Generated: ${new Date().toLocaleString()}`);
          if (artifactHash) lines.push(`Artifact: ${artifactHash}`);
          if (baseChoice) lines.push(`OSCAL Directory: ${baseChoice}`);
          lines.push(`Score: ${scoreVal}%`);
          lines.push(`Passed: ${passedVal}`);
          lines.push(`Failed: ${failedVal}`);
          for (const t of lines) { doc.text(String(t), 14, y); y += 6; }
          const blob: Blob = doc.output('blob');
          if (mode === 'open') {
            const url = URL.createObjectURL(blob);
            const win = window.open(url, '_blank');
            if (!win) {
              toast({ title: 'Popup blocked', description: 'Allow popups or use Download the Report.', variant: 'destructive' });
            } else {
              pendingToast.update({ title: 'Report opened', description: 'PDF opened in a new tab' } as any);
            }
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } else {
            saveBlob(blob, filename);
            pendingToast.update({ title: 'PDF exported', description: filename } as any);
          }
        } catch (e) {
          try { console.error('[ui] export(open) failed', e); } catch {}
          toast({ title: 'Export failed', description: 'We could not open the PDF. Please try again.', variant: 'destructive' });
        }
      }
    } catch (e) {
      try { console.error('[ui] export failed', e); } catch {}
      toast({ title: 'Export failed', description: 'We could not export the PDF. Please try again.', variant: 'destructive' });
    }
  };

  const exportPdf = async () => { await generatePdf('download'); };
  const viewPdf = async () => { await generatePdf('open'); };

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 cosmic-grid">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-bold tracking-tighter text-foreground">
            CompliPortal
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Verify Your SBOM or Smart Contract for FedRAMP Compliance in less then 10 Minutes.
          </p>
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <span>Network:</span>
            <Badge variant="outline">Algorand TestNet</Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Upload Section */}
          <Card className="cosmic-glass">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-5 w-5" />
                Upload Artifact
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium">What are you uploading?</div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setArtifactKind('sbom')}
                    className={`text-left rounded-md border p-3 transition ${artifactKind === 'sbom' ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-foreground/30'}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold">SBOM</div>
                      <div className={`w-2 h-2 rounded-full ${artifactKind === 'sbom' ? 'bg-primary' : 'bg-muted-foreground/40'}`} />
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">CycloneDX / SPDX software bill of materials</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArtifactKind('oscal')}
                    className={`text-left rounded-md border p-3 transition ${artifactKind === 'oscal' ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-foreground/30'}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold">OSCAL</div>
                      <div className={`w-2 h-2 rounded-full ${artifactKind === 'oscal' ? 'bg-primary' : 'bg-muted-foreground/40'}`} />
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">NIST OSCAL docs (Component, SSP, SAR, POA&M…)</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArtifactKind('smart_contract')}
                    className={`text-left rounded-md border p-3 transition ${artifactKind === 'smart_contract' ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-foreground/30'}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold">Smart Contract</div>
                      <div className={`w-2 h-2 rounded-full ${artifactKind === 'smart_contract' ? 'bg-primary' : 'bg-muted-foreground/40'}`} />
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">Smart contract source</div>
                  </button>
                </div>
              </div>

              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'file' | 'paste' | 'github')}>
                <TabsList className="inline-flex w-full gap-2">
                  <TabsTrigger value="file" className="flex-1 rounded-md px-2 py-2 text-sm">Upload File</TabsTrigger>
                  <TabsTrigger value="paste" className="flex-1 rounded-md px-2 py-2 text-sm">Paste Your Artical here</TabsTrigger>
                  {artifactKind === 'sbom' && (
                    <TabsTrigger value="github" className="flex-1 rounded-md px-2 py-2 text-sm">GitHub Link</TabsTrigger>
                  )}
                </TabsList>

                {artifactKind === 'oscal' && (
                  <div className="mt-3 space-y-2">
                    <div className="text-xs text-muted-foreground">OSCAL model type</div>
                    <Select value={oscalModel} onValueChange={(v) => setOscalModel(v as any)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select OSCAL model" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="component-definition">Component Definition</SelectItem>
                        <SelectItem value="ssp">SSP</SelectItem>
                        <SelectItem value="sar">SAR</SelectItem>
                        <SelectItem value="poam">POA&M</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <TabsContent value="file" className="mt-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-6 sm:p-8 text-center flex items-center justify-center min-h-[140px]">
                    <input
                      type="file"
                      id="file-upload"
                      className="hidden"
                      onChange={handleFileUpload}
                      accept={artifactKind === 'sbom' ? '.json,.xml' : (artifactKind === 'oscal' ? '.json' : '')}
                    />
                    <label
                      htmlFor="file-upload"
                      className="cursor-pointer flex flex-col items-center space-y-2 w-full"
                    >
                      <Upload className="h-12 w-12 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">
                        {artifactKind === 'sbom' ? 'Drop your SBOM (CycloneDX/SPDX JSON or XML) here, or click to browse' : artifactKind === 'oscal' ? 'Drop your OSCAL JSON (component-definition, SSP, SAR, POA&M) here, or click to browse' : 'Drop your smart contract source here, or click to browse'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        We’ll auto-detect and validate the format to help catch mistakes.
                      </span>
                    </label>
                  </div>
                  <div className="text-xs text-muted-foreground mt-2">
                    {detectedKind ? (
                      <span>
                        Format check: <span className="text-foreground">✔ {detectedKind.toUpperCase()}</span>{detectedHint ? ` detected (${detectedHint})` : ''}
                      </span>
                    ) : (
                      <span> </span>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="paste" className="mt-4">
                  <div className="space-y-3">
                    <Textarea
                      placeholder={artifactKind === 'sbom' ? 'Paste SBOM JSON (CycloneDX/SPDX) here' : artifactKind === 'oscal' ? 'Paste OSCAL JSON (component-definition, SSP, SAR, POA&M) here' : 'Paste smart contract source here'}
                      value={pasteJson}
                      onChange={(e) => setPasteJson(e.target.value)}
                      className="min-h-[160px] sm:min-h-[200px] font-mono text-sm resize-y"
                    />
                    <div className="flex justify-end">
                      <Button onClick={handlePasteUpload} variant="secondary" className="w-full sm:w-auto">Upload</Button>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {detectedKind ? (
                        <span>
                          Format check: <span className="text-foreground">✔ {detectedKind.toUpperCase()}</span>{detectedHint ? ` detected (${detectedHint})` : ''}
                        </span>
                      ) : (
                        <span>We’ll auto-detect and validate the format to help catch mistakes.</span>
                      )}
                    </div>
                  </div>
                </TabsContent>

                {artifactKind === 'sbom' && (
                <TabsContent value="github" className="mt-4">
                  <div className="space-y-3">
                    <input
                      type="text"
                      placeholder={artifactKind === 'sbom' ? 'owner/repo or GitHub file URL (Raw)' : 'Paste GitHub Raw URL to an OSCAL JSON (component-definition, SSP, SAR, POA&M)'}
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      className="w-full rounded-md border p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <div className="flex justify-end items-center gap-2">
                      <Button onClick={async () => {
                        try {
                          setGithubBusy(true);
                          await handleGithubUpload();
                        } finally {
                          setGithubBusy(false);
                        }
                      }} variant="secondary" disabled={githubBusy || !githubUrl} className="w-full sm:w-auto">
                        {githubBusy ? 'Fetching…' : 'Fetch & Upload'}
                      </Button>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {artifactKind === 'sbom' ? 'Tip: use a GitHub repo (owner/repo) to generate SBOM, or paste a Raw file URL.' : 'Tip: paste a GitHub Raw URL to an OSCAL JSON (component-definition, SSP, SAR, POA&M).'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {detectedKind ? (
                        <span>
                          Format check: <span className="text-foreground">✔ {detectedKind.toUpperCase()}</span>{detectedHint ? ` detected (${detectedHint})` : ''}
                        </span>
                      ) : (
                        <span>We’ll auto-detect and validate the format to help catch mistakes.</span>
                      )}
                    </div>
                  </div>
                </TabsContent>
                )}
              </Tabs>

              {uploadedFile && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 p-3 bg-muted rounded-lg">
                  <div className="flex items-center gap-2">
                    <FileCheck className="h-4 w-4 text-green-500" />
                    <span className="text-sm truncate max-w-[280px]">{uploadedFile.name}</span>
                  </div>
                  <div className="mt-2 sm:mt-0 sm:ml-auto flex items-center gap-2">
                    <Badge variant="secondary">{Math.round(uploadedFile.size / 1024)} KB</Badge>
                  </div>
                </div>
              )}

              {artifactDetails && (() => {
                // Determine if this is an OSCAL artifact
                const isOscal = artifactKind === 'oscal' ||
                  ['component-definition', 'ssp', 'sar', 'poam', 'system-security-plan', 'assessment-results', 'plan-of-action-and-milestones'].includes(String(artifactDetails.type || '').toLowerCase());

                // Format OSCAL type for display
                const formatOscalType = (type: string) => {
                  const typeMap: Record<string, string> = {
                    'component-definition': 'Component Definition',
                    'ssp': 'System Security Plan',
                    'system-security-plan': 'System Security Plan',
                    'sar': 'Assessment Results',
                    'assessment-results': 'Assessment Results',
                    'poam': 'Plan of Action & Milestones',
                    'plan-of-action-and-milestones': 'Plan of Action & Milestones',
                  };
                  return typeMap[type.toLowerCase()] || type;
                };

                // Get display name - prefer title from metadata for OSCAL
                const displayName = isOscal
                  ? (artifactDetails.metadata?.title || artifactDetails.name || artifactDetails.metadata?.name || 'Untitled OSCAL Document')
                  : (artifactDetails.name || artifactDetails.metadata?.name || uploadedFile?.name || '—');

                return (
                  <div className="p-3 border border-border rounded-lg text-xs space-y-1">
                    <div className="font-medium text-sm">Parsed Artifact</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="opacity-70">Type</div>
                      <div>{isOscal ? formatOscalType(String(artifactDetails.type || oscalModel || 'oscal')) : String(artifactDetails.type || '—')}</div>

                      {/* OSCAL-specific fields */}
                      {isOscal ? (
                        <>
                          <div className="opacity-70">Title</div>
                          <div className="truncate">{displayName}</div>

                          {artifactDetails.metadata?.version && (
                            <>
                              <div className="opacity-70">Version</div>
                              <div>{String(artifactDetails.metadata.version)}</div>
                            </>
                          )}

                          <div className="opacity-70">ID</div>
                          <div className="truncate font-mono text-[10px]">{String(artifactDetails.id || '—')}</div>

                          {(artifactDetails.components?.length > 0 || artifactDetails.metadata?.components?.length > 0) && (
                            <>
                              <div className="opacity-70">Components</div>
                              <div>{artifactDetails.components?.length || artifactDetails.metadata?.components?.length || 0}</div>
                            </>
                          )}

                          {artifactDetails.metadata?.['oscal-version'] && (
                            <>
                              <div className="opacity-70">OSCAL Version</div>
                              <div>{String(artifactDetails.metadata['oscal-version'])}</div>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          {/* Non-OSCAL fields (SBOM, Smart Contract) */}
                          <div className="opacity-70">Language</div>
                          <div>{String(artifactDetails.language || '—')}</div>

                          <div className="opacity-70">Format</div>
                          <div>{String(artifactDetails.format || '—')}</div>

                          <div className="opacity-70">Name</div>
                          <div>{displayName}</div>

                          {artifactDetails.version && (
                            <>
                              <div className="opacity-70">Version</div>
                              <div>{String(artifactDetails.version)}</div>
                            </>
                          )}

                          <div className="opacity-70">Filename</div>
                          <div className="truncate">{String(artifactDetails.filename || uploadedFile?.name || '—')}</div>

                          <div className="opacity-70">Code Size</div>
                          <div>{typeof artifactDetails.code_size === 'number' ? `${artifactDetails.code_size} bytes` : '—'}</div>

                          <div className="opacity-70">ID</div>
                          <div className="truncate">{String(artifactDetails.id || '—')}</div>

                          <div className="opacity-70">Hash</div>
                          <div className="truncate">{String(artifactDetails.hash || '—')}</div>

                          <div className="opacity-70">Components</div>
                          <div>{Array.isArray(artifactDetails.components) ? artifactDetails.components.length : (Array.isArray(artifactDetails.dependencies) ? artifactDetails.dependencies.length : 0)}</div>

                          <div className="opacity-70">Functions</div>
                          <div>{Array.isArray(artifactDetails.functions) ? artifactDetails.functions.length : '—'}</div>

                          <div className="opacity-70">Imports</div>
                          <div className="truncate max-w-[320px]">
                            {Array.isArray(artifactDetails.imports) && artifactDetails.imports.length > 0
                              ? (() => {
                                  const imps = artifactDetails.imports as any[];
                                  const first = imps.slice(0, 3).join(', ');
                                  const more = imps.length - 3;
                                  return `${first}${more > 0 ? ` (+${more} more)` : ''}`;
                                })()
                              : '—'}
                          </div>

                          <div className="opacity-70">Dependencies</div>
                          <div className="truncate max-w-[320px]">
                            {Array.isArray(artifactDetails.dependencies) && artifactDetails.dependencies.length > 0
                              ? (() => {
                                  const deps = artifactDetails.dependencies as any[];
                                  const first = String(deps[0]?.name || deps[0]?.id || '1');
                                  const more = deps.length - 1;
                                  return `${deps.length} • ${first}${more > 0 ? ` (+${more} more)` : ''}`;
                                })()
                              : (Array.isArray(artifactDetails.dependencies) ? '0' : '—')}
                          </div>
                        </>
                      )}
                    </div>
                    {artifactDetails.description && (
                      <div className="mt-1 col-span-2 text-muted-foreground">
                        {String(artifactDetails.description)}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="space-y-2">
                <label className="text-sm font-medium">Compliance Standard {profiles.find((p) => p.id === complianceStandard)?.name || complianceStandard}</label>
                <Select value={complianceStandard} onValueChange={(v) => { try { console.debug('[ui] select profile', { value: v }); } catch {}; setComplianceStandard(v); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select compliance framework" />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {usedFallback && (
                  <div className="text-xs text-muted-foreground">Using default profiles while the server list is unavailable.</div>
                )}
                {/* AI disclaimer and acceptance */}
                <div className="flex items-center gap-2 pt-2">
                  <input id="ai-accept" type="checkbox" checked={aiDisclaimerAccepted} onChange={(e) => setAiDisclaimerAccepted(e.target.checked)} />
                  <label htmlFor="ai-accept" className="text-xs text-muted-foreground">
                    I have read and accept the AI disclaimer.
                    <button type="button" className="ml-2 text-primary underline" onClick={() => setAiDisclaimerOpen(!aiDisclaimerOpen)}>Read</button>
                  </label>
                </div>
                {aiDisclaimerOpen && (
                  <div className="mt-2 text-xs text-muted-foreground border rounded-md p-2">
                    Our AI system is currently in its beta phase, and while we strive for accuracy and reliability, it may occasionally produce unexpected or imprecise responses. We’re continuously working to make it better, and your feedback plays a vital role in helping us improve.
                    <br />
                    Thank you for your understanding and support as we refine and enhance this experience together.
                  </div>
                )}
              </div>

              <Button
                onClick={startAnalysis}
                disabled={(!artifactId || !complianceStandard || isAnalyzing || !aiDisclaimerAccepted) || (artifactKind !== 'oscal' && !artifactHash)}
                className="w-full"
              >
                {isAnalyzing ? 'Processing...' : 'Start Verification'}
              </Button>
            </CardContent>
          </Card>

          {/* Results Section */}
          <Card className="cosmic-glass">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Verification Results
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {isAnalyzing && (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span>Analysis Progress</span>
                    <span>{analysisProgress}%</span>
                  </div>
                  <Progress value={analysisProgress} className="h-2" />
                  <p className="text-xs text-muted-foreground">
                    AI is analyzing your artifact against {profiles.find((p) => p.id === complianceStandard)?.name || complianceStandard} controls...
                  </p>
                </div>
              )}

              {(verificationStatus || shouldPoll) && (
                <div className={`flex items-center justify-between gap-3 p-3 rounded-lg border ${(() => { const isVerifiedVisual = verificationStatus === 'verified'; return isVerifiedVisual ? 'bg-green-500/10 border-green-500/20' : verificationStatus === 'failed' ? 'bg-red-500/10 border-red-500/20' : 'bg-amber-500/10 border-amber-500/20'; })()}`}>
                  <div className="flex items-center gap-2">
                    {(() => {
                      const isVerifiedVisual = verificationStatus === 'verified';
                      const iconCls = isVerifiedVisual ? 'text-green-500' : verificationStatus === 'failed' ? 'text-red-500' : 'text-amber-500';
                      const text = verificationStatus === 'failed'
                        ? 'Verification failed'
                        : isVerifiedVisual
                        ? 'Verification completed'
                        : 'Verification in progress';
                      return (
                        <>
                          <Shield className={`h-4 w-4 ${iconCls}`} />
                          <span className={`text-sm ${iconCls}`}>{text}</span>
                        </>
                      );
                    })()}
                  </div>
                  <Button variant="ghost" size="sm" className="p-0 h-auto" asChild>
                    <a
                      href={statusData?.registry_tx_url || (statusData?.registry_tx_id ? `${NETWORK_BASE}/tx/${statusData.registry_tx_id}` : FALLBACK_REGISTRY_TX_LIST)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                </div>
              )}

              {/* Live Summary (steps & links) */}
              {summary && (
                <div className="p-3 rounded-md border text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Verification Summary</span>
                    <span className="opacity-70">{verificationStatus === 'verified' ? 'completed' : (verificationStatus === 'failed' ? 'failed' : String(summary?.overall_status || '—'))}</span>
                  </div>
                  {Array.isArray(summary?.steps) && summary.steps.length > 0 && (
                    <div className="grid grid-cols-2 gap-1">
                      {summary.steps.filter((st: any) => { const nm = String(st?.name || '').toLowerCase(); return nm !== 'registry_update' && nm !== 'oracle_submit'; }).map((st: any, i: number) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <span className="truncate">• {String(st?.name || 'step')}</span>
                          <span className="opacity-70">{String(st?.status || '—')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Removed: Open Bundle inside inline summary section */}
                </div>
              )}

              {complianceScore !== null && (
                <div className="space-y-4">
                  <div className="text-center space-y-2">
                    <div className="text-3xl font-bold text-green-500">{complianceScore}%</div>
                    <p className="text-sm text-muted-foreground">Compliance Score</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div className="space-y-1">
                      <div className="text-2xl font-semibold text-green-500">{controlsPassed ?? '—'}</div>
                      <p className="text-xs text-muted-foreground">Controls Passed</p>
                    </div>
                    <div className="space-y-1">
                      <div className="text-2xl font-semibold text-red-500">{controlsFailed ?? '—'}</div>
                      <p className="text-xs text-muted-foreground">Controls Failed</p>
                    </div>
                  </div>
                  {/* Status banner moved above to show even when score is not available */}
                </div>
              )}

              {/* OSCAL Advanced Security Assessment Panel */}
              {artifactKind === 'oscal' && artifactId && verificationStatus === 'verified' && !showOscalAssessmentPanel && (
                <Card className="border-2 border-dashed border-primary/30 bg-gradient-to-br from-primary/5 to-primary/10">
                  <CardContent className="p-6 space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-primary/10">
                        <Microscope className="h-6 w-6 text-primary" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-lg">Advanced Security Assessment</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Run a comprehensive AI-powered assessment against NIST 800-53 security controls
                          to identify gaps and generate detailed remediation guidance.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 text-sm text-muted-foreground">
                      <p className="font-medium text-foreground">Assessment includes:</p>
                      <ul className="space-y-1 ml-4">
                        <li className="flex items-center gap-2">
                          <Shield className="h-3 w-3 text-green-500" />
                          Risk analysis across all security controls
                        </li>
                        <li className="flex items-center gap-2">
                          <Shield className="h-3 w-3 text-green-500" />
                          Detailed findings with severity ratings
                        </li>
                        <li className="flex items-center gap-2">
                          <Shield className="h-3 w-3 text-green-500" />
                          Specific implementation recommendations
                        </li>
                        <li className="flex items-center gap-2">
                          <Shield className="h-3 w-3 text-green-500" />
                          Auto-generated Plan of Action & Milestones
                        </li>
                      </ul>
                    </div>

                    <Button
                      onClick={() => setShowOscalAssessmentPanel(true)}
                      className="w-full"
                      size="lg"
                    >
                      <Microscope className="h-4 w-4 mr-2" />
                      Run Security Assessment
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* OSCAL Assessment Panel (Full Dashboard) */}
              {artifactKind === 'oscal' && artifactId && showOscalAssessmentPanel && (
                <OscalAssessmentPanel
                  artifactId={artifactId}
                  artifactHash={artifactHash}
                  artifactTitle={artifactDetails?.title || artifactDetails?.name || uploadedFile?.name}
                  onAssessmentComplete={(id, results) => {
                    setOscalAssessmentId(id);
                    // Update compliance metrics from SAR results
                    const compStatus = results?.results?.compliance_status || {};
                    const passed = Object.values(compStatus).filter((v) => v === 'pass').length;
                    const failed = Object.values(compStatus).filter((v) => v === 'fail').length;
                    const total = passed + failed;
                    if (total > 0) {
                      setComplianceScore(Math.round((passed / total) * 100));
                      setControlsPassed(passed);
                      setControlsFailed(failed);
                    }
                    // Update findings
                    const riskItems = results?.results?.risk_assessment || [];
                    if (riskItems.length > 0) {
                      setFindings(riskItems.map((r: any) => ({
                        title: r.risk,
                        severity: r.severity,
                        description: r.risk,
                      })));
                    }
                  }}
                />
              )}

              {/* Hide these buttons for OSCAL - they have their own export/share in the panel */}
              {(complianceScore !== null || verificationStatus) && artifactKind !== 'oscal' && (
                <div className="space-y-4">
                  {/* Primary actions with clear labels (no hashes required) */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={viewPdf} className="w-full" variant="outline" disabled={!oscalLinks && (!findings || findings.length === 0) && complianceScore === null}>
                      View Report
                    </Button>
                    <Button onClick={exportPdf} className="w-full" variant="secondary" disabled={!oscalLinks && (!findings || findings.length === 0) && complianceScore === null}>
                      Download the Report
                    </Button>
                  </div>
                  <div>
                    <Button onClick={downloadAllVerificationFiles} className="w-full" disabled={!oscalLinks?.directory_url}>
                      <Download className="h-4 w-4 mr-2" />
                      Download All Verification Files
                    </Button>
                  </div>

                  {/* Direct verification links */}
                  <div className="grid sm:grid-cols-2 gap-2">
                    <Button asChild variant="outline" className="w-full">
                      <a href={statusData?.registry_tx_url || (statusData?.registry_tx_id ? `${NETWORK_BASE}/tx/${statusData.registry_tx_id}` : FALLBACK_REGISTRY_TX_LIST)} target="_blank" rel="noreferrer">
                        View Registry Transaction <ExternalLink className="h-3 w-3 ml-2" />
                      </a>
                    </Button>
                    {(statusData?.oracle_tx_url || statusData?.oracle_tx_id) && (
                      <Button asChild variant="outline" className="w-full">
                        <a href={statusData?.oracle_tx_url || `${NETWORK_BASE}/tx/${statusData.oracle_tx_id}`} target="_blank" rel="noreferrer">
                          View Oracle Transaction <ExternalLink className="h-3 w-3 ml-2" />
                        </a>
                      </Button>
                    )}
                    {(oscalLinks?.directory_url || oscalLinks?.directory_cid) && (
                      <Button asChild variant="outline" className="w-full">
                        <a
                          href={
                            // Use a public gateway for opening directory in a new tab so relative links work
                            oscalLinks?.directory_url
                              ? oscalLinks.directory_url
                              : (oscalLinks?.directory_cid ? `https://ipfs.io/ipfs/${oscalLinks.directory_cid}/` : '#')
                          }
                          target="_blank" rel="noreferrer"
                        >
                          Open OSCAL Bundle <ExternalLink className="h-3 w-3 ml-2" />
                        </a>
                      </Button>
                    )}
                  </div>

                  {/* Advanced section: reveal raw IDs with copy buttons */}
                  {artifactHash && (
                    <div className="pt-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Artifact Hash</span>
                        <div className="flex items-center gap-2">
                          <code className="truncate max-w-[300px]">{artifactHash}</code>
                          <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copyToClipboard('Artifact hash', artifactHash)}>
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Reveal individual file links if present */}
                  {oscalLinks ? (
                    <div className="grid grid-cols-2 gap-2">
                      {oscalLinks.component_definition && (
                        <a className="block rounded-md border border-border p-3 hover:bg-muted/40" href={oscalLinks.component_definition} target="_blank" rel="noreferrer">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span>Component Definition</span>
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </div>
                        </a>
                      )}
                      {oscalLinks.assessment_plan && (
                        <a className="block rounded-md border border-border p-3 hover:bg-muted/40" href={oscalLinks.assessment_plan} target="_blank" rel="noreferrer">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span>Assessment Plan</span>
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </div>
                        </a>
                      )}
                      {oscalLinks.assessment_results && (
                        <a className="block rounded-md border border-border p-3 hover:bg-muted/40" href={oscalLinks.assessment_results} target="_blank" rel="noreferrer">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span>Assessment Results</span>
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </div>
                        </a>
                      )}
                      {oscalLinks.poam && (
                        <a className="block rounded-md border border-border p-3 hover:bg-muted/40" href={oscalLinks.poam} target="_blank" rel="noreferrer">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span>POA&M</span>
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </div>
                        </a>
                      )}
                      {oscalLinks.system_security_plan && (
                        <a className="block rounded-md border border-border p-3 hover:bg-muted/40" href={oscalLinks.system_security_plan} target="_blank" rel="noreferrer">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span>System Security Plan</span>
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </div>
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      <span>• Component Definition</span>
                      <span>• Assessment Plan</span>
                      <span>• Assessment Results</span>
                      <span>• POA&M</span>
                      <span>• System Security Plan</span>
                    </div>
                  )}

                  {(feedbackReady && feedbackStep !== 'hidden') && (
                    <div className="mt-3 border border-border rounded-md p-3 space-y-3 bg-muted/30 shadow-sm">
                      {feedbackStep === 'stars' && (
                        <div className="space-y-2">
                          <div className="text-sm font-medium">How was your verification experience?</div>
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-1" role="radiogroup" aria-label="Rate your experience from 1 to 5">
                              {[1,2,3,4,5].map((n) => {
                                const selected = (feedbackRating||0) >= n;
                                return (
                                  <Button
                                    key={n}
                                    role="radio"
                                    aria-checked={selected}
                                    title={`${n} star${n>1?'s':''}`}
                                    aria-label={`${n} star${n>1?'s':''}`}
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0"
                                    disabled={feedbackBusy}
                                    onClick={() => handleStarClick(n)}
                                  >
                                    <Star className={`h-5 w-5 ${selected ? 'text-yellow-500' : 'text-muted-foreground'}`} fill={selected ? 'currentColor' : 'none'} />
                                  </Button>
                                );
                              })}
                            </div>
                            <div className="text-xs text-muted-foreground">{feedbackRating ? `${feedbackRating}/5` : '1=Poor · 5=Excellent'}</div>
                          </div>
                          <div className="flex justify-end">
                            <Button size="sm" disabled={feedbackBusy || !feedbackRating} onClick={() => setFeedbackStep('details')}>Next</Button>
                          </div>
                        </div>
                      )}

                      {feedbackStep === 'details' && (
                        <div className="space-y-3">
                          <div className="text-sm font-medium flex items-center justify-between">
                            <span>Tell us more</span>
                            <span className="text-xs text-muted-foreground">Optional</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <div className="text-sm">NPS (0–10)</div>
                            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Net Promoter Score from 0 to 10">
                              {[0,1,2,3,4,5,6,7,8,9,10].map((n) => (
                                <Button key={n} role="radio" aria-checked={feedbackNps===n} title={`NPS ${n}`} aria-label={`NPS ${n}`} variant={(feedbackNps===n)?'secondary':'outline'} size="sm" className="h-7 w-7 p-0 rounded-full" disabled={feedbackBusy} onClick={() => setFeedbackNps(n)}>{n}</Button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <Textarea value={feedbackComment} onChange={(e)=> setFeedbackComment(e.target.value)} placeholder="What worked well? What could be better?" className="min-h-[88px]" />
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setFeedbackStep('stars')} disabled={feedbackBusy}>Back</Button>
                            <Button onClick={handleSubmitDetails} disabled={feedbackBusy}>Submit</Button>
                          </div>
                        </div>
                      )}

                      {feedbackStep === 'consent' && (
                        <div className="space-y-3">
                          <div className="text-sm">May we use your feedback publicly?</div>
                          <div className="flex gap-2 justify-end">
                            <Button variant="outline" disabled={feedbackBusy} onClick={() => handleConsent(false)}>Not now</Button>
                            <Button disabled={feedbackBusy} onClick={() => handleConsent(true)}>Save</Button>
                          </div>
                        </div>
                      )}

                      {feedbackStep === 'done' && (
                        (() => {
                          const s = String(nftInfo?.status || '').toUpperCase();
                          const isMinted = s === 'MINTED' || s === 'TRANSFERRED';
                          if (isMinted) {
                            return (
                              <div className="space-y-2">
                                <div className="text-sm font-semibold">You have successfully unlocked the CompliPortal.</div>
                                <div className="flex items-center gap-2">
                                  <Button size="sm" onClick={() => { setMintDialogDismissed(false); setMintDialogOpen(true); try { if (nftInfo?.token_id && !nftImageUrl) { void loadNftMedia(nftInfo.token_id as any); } } catch {} }}>View NFT</Button>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div className="space-y-2">
                              <div className="text-xs text-muted-foreground">Thanks for your feedback.</div>
                              <div className="flex items-center gap-2">
                                <Button size="sm" disabled={feedbackBusy || nftFlow==='minting' || nftFlow==='polling'} onClick={handleClaimNft}>Claim NFT</Button>
                                {nftFlow !== 'idle' && (
                                  <span className="text-xs text-muted-foreground">
                                    {nftFlow === 'challenging' && 'Getting challenge…'}
                                    {nftFlow === 'signing' && 'Waiting for wallet signature…'}
                                    {nftFlow === 'verifying' && 'Verifying wallet…'}
                                    {nftFlow === 'minting' && 'Minting…'}
                                    {nftFlow === 'polling' && 'Finalizing…'}
                                    {nftFlow === 'waiting_optin' && 'Waiting for opt-in to transfer…'}
                                    {nftFlow === 'transferred' && 'Transferred'}
                                    {nftFlow === 'error' && 'Error'}
                                  </span>
                                )}
                              </div>
                              {nftFlow === 'waiting_optin' && (
                                <div className="flex items-center gap-2">
                                  <Button size="sm" variant="secondary" onClick={handleTransferNft}>Transfer after opt-in</Button>
                                  {nftInfo?.token_id && <span className="text-xs text-muted-foreground">Asset ID: {String(nftInfo.token_id)}</span>}
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Fallback helper text when there is a status but no score yet */}
              {(verificationStatus && complianceScore === null && (!findings || findings.length === 0)) && (
                <p className="text-xs text-muted-foreground">
                  Waiting for OSCAL reports. This can take a few seconds after the on-chain update completes.
                </p>
              )}
              {reportsUnavailable && (
                <div className="text-xs text-muted-foreground">
                  {reportsUnavailable}
                  <button
                    className="underline ml-1"
                    onClick={() => { setReportsUnavailable(null); noUrlCompletedRef.current = 0; try { startSummaryPolling(artifactHash); } catch {} }}
                  >
                    Check again
                  </button>
                </div>
              )}

              {/* Findings Panel - hide for OSCAL since it has its own findings tab */}
              {findings && findings.length > 0 && artifactKind !== 'oscal' && (
                <div className="space-y-3">
                  <div className="text-sm font-semibold">Findings</div>
                  <div className="space-y-2 max-h-64 overflow-auto pr-1">
                    {findings.map((f, idx) => (
                      <div key={idx} className="p-3 border border-border rounded-md">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-medium truncate">{f.title || f.id || 'Finding'}</div>
                          {f.severity && (
                            <Badge variant={String(f.severity).toLowerCase() === 'high' ? 'destructive' : 'secondary'}>
                              {String(f.severity)}
                            </Badge>
                          )}
                        </div>
                        {f.description && (
                          <div className="mt-1 text-xs text-muted-foreground line-clamp-3">{f.description}</div>
                        )}
                        {Array.isArray(f.control_tags) && f.control_tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {f.control_tags.slice(0, 4).map((t: string, i: number) => (
                              <Badge key={i} variant="outline" className="text-[10px]">{t}</Badge>
                            ))}
                            {f.control_tags.length > 4 && (
                              <span className="text-[10px] text-muted-foreground">+{f.control_tags.length - 4} more</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {oscalLinks && (
                    <div className="text-xs text-muted-foreground">
                      Source: <a href={oscalLinks.assessment_results || oscalLinks.directory_url} target="_blank" rel="noreferrer" className="underline">assessment-results</a>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Features Overview (now actionable) */}
        <div className="grid md:grid-cols-3 gap-6 mt-12">
          <Button asChild variant="outline" className="cosmic-glass text-center h-auto py-6">
            <a href={(oscalLinks?.assessment_results || oscalLinks?.directory_url) || '#'} target={oscalLinks ? '_blank' : undefined} rel="noreferrer">
              <CardContent className="pt-0">
                <Shield className="h-8 w-8 mx-auto mb-3 text-primary" />
                <h3 className="font-semibold mb-2">AI-Powered Analysis</h3>
                <p className="text-sm text-muted-foreground">
                  Advanced analysis{readMinutes ? ` • ~${readMinutes} min read` : ''}
                </p>
              </CardContent>
            </a>
          </Button>

          <Button asChild variant="outline" className="cosmic-glass text-center h-auto py-6">
            <a href={(oscalLinks?.directory_url || (oscalLinks?.directory_cid ? `https://ipfs.io/ipfs/${oscalLinks.directory_cid}/` : '#'))} target={oscalLinks ? '_blank' : undefined} rel="noreferrer">
              <CardContent className="pt-0">
                <FileCheck className="h-8 w-8 mx-auto mb-3 text-primary" />
                <h3 className="font-semibold mb-2">OSCAL Compliance</h3>
                <p className="text-sm text-muted-foreground">
                  Open verified OSCAL directory
                </p>
              </CardContent>
            </a>
          </Button>

          <Button asChild variant="outline" className="cosmic-glass text-center h-auto py-6">
            <a href={(statusData?.registry_tx_url || (statusData?.registry_tx_id ? `${NETWORK_BASE}/tx/${statusData.registry_tx_id}` : FALLBACK_REGISTRY_TX_LIST))} target="_blank" rel="noreferrer">
              <CardContent className="pt-0">
                <ExternalLink className="h-8 w-8 mx-auto mb-3 text-primary" />
                <h3 className="font-semibold mb-2">Blockchain Verified</h3>
                <p className="text-sm text-muted-foreground">
                  View registry transaction on TestNet explorer
                </p>
              </CardContent>
            </a>
          </Button>
        </div>
      </div>
      <Dialog
        open={mintDialogOpen}
        onOpenChange={(v) => {
          setMintDialogOpen(v);
          if (v) setMintDialogDismissed(false);
          else setMintDialogDismissed(true);
        }}
      >
        <DialogContent withSnow className="w-[92vw] max-w-md border border-primary/30 shadow-2xl sm:rounded-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-center">🎉 Congratulations, {getAuthedName()}!</DialogTitle>
            <DialogDescription className="text-center text-balance">
              <span className="font-semibold text-primary">You’ve officially joined the CompliLedger Beta Tester Circle!</span>
              <br />
              <span className="text-muted-foreground">As one of our early pioneers, you’ve helped shape the future of AI-driven compliance — and we couldn’t be more grateful for your contribution.</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="relative">
              <img
                src={imgSrc}
                onError={(e) => {
                  // Rotate to the next gateway; fall back to local placeholder to avoid CORS 429 loops
                  if (imgAttempts > 6) { (e.currentTarget as HTMLImageElement).src = '/placeholder.svg'; return; }
                  const current = (e.currentTarget as HTMLImageElement).src;
                  const next = nextGatewayUrl(current) || (current.includes('/placeholder.svg') ? null : '/placeholder.svg');
                  if (next) {
                    setImgAttempts((n) => n + 1);
                    setImgSrc(next);
                  } else {
                    (e.currentTarget as HTMLImageElement).src = '/placeholder.svg';
                  }
                }}
                alt="NFT"
                className="w-full h-auto rounded-xl border border-primary/30 shadow-lg object-contain max-h-[50vh]"
              />
              {showSparkles && (
                <div className="sparkle-container">
                  {sparkles.map((s, i) => (
                    <span key={i} className="sparkle" style={{ top: `${s.top}%`, left: `${s.left}%`, animationDelay: `${s.delay}ms` }} />
                  ))}
                </div>
              )}
            </div>
            <div className="text-sm font-medium text-center">
              {nftName || (nftInfo?.token_id ? `CompliLedger Beta Tester #${nftInfo.token_id}` : 'CompliLedger NFT')}
            </div>
            <div className="flex gap-3 justify-center">
              {nftInfo?.explorer_asset && (
                <Button asChild>
                  <a href={nftInfo.explorer_asset} target="_blank" rel="noreferrer">View Asset</a>
                </Button>
              )}
              {nftInfo?.explorer_tx && (
                <Button asChild variant="outline">
                  <a href={nftInfo.explorer_tx} target="_blank" rel="noreferrer">View Transaction</a>
                </Button>
              )}
            </div>
          </div>
          <DialogFooter className="justify-center">
            <Button onClick={() => setMintDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CompanyPortal;