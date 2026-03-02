import { supabase } from './supabase';
const PROD_FALLBACK = 'https://rmf-backend-production.up.railway.app';
export let BASE_URL =
  (import.meta.env.VITE_API_BASE_URL && import.meta.env.VITE_API_BASE_URL.trim()) ||
  PROD_FALLBACK;

export const FEEDBACK_BASE_URL =
  (import.meta.env.VITE_FEEDBACK_BASE_URL && import.meta.env.VITE_FEEDBACK_BASE_URL.trim()) ||
  'https://compli-feedback-production.up.railway.app';

// OSCAL service base
export const OSCAL_BASE_URL =
  (import.meta.env.VITE_OSCAL_BASE_URL && import.meta.env.VITE_OSCAL_BASE_URL.trim()) ||
  'https://rmf-backend-production.up.railway.app';

// GitHub SBOM service (gh-senti)
export const GH_SENTI_BASE_URL =
  (import.meta.env.VITE_GH_SENTI_BASE_URL && import.meta.env.VITE_GH_SENTI_BASE_URL.trim()) ||
  'https://gh-senti-production.up.railway.app';

// Optional alias for BASE_URL
export let BASEURL = BASE_URL;

export function setApiBaseUrl(nextBaseUrl: string) {
  const trimmed = String(nextBaseUrl || '').trim();
  const normalized = trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
  if (!normalized) return;
  BASE_URL = normalized;
  BASEURL = normalized;
}

// --------------------
// Types (from backend docs)
// --------------------
export interface ApiError { detail: string | { msg: string; type: string; loc?: (string|number)[] }[] }

// Direct request to OSCAL_BASE_URL
async function reqOscal<T>(path: string, init?: (RequestInit & { suppressErrorLog?: boolean; timeoutMs?: number })): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = init?.timeoutMs ?? 300000;
  const id = setTimeout(() => controller.abort(), timeoutMs);
  const url = `${OSCAL_BASE_URL}${path}`;
  const method = (init?.method || 'GET').toUpperCase();

  try {
    const bodyPreview = init?.body ? (typeof init.body === 'string' ? `${init.body.length}b` : 'body') : '—';
    // eslint-disable-next-line no-console
    console.debug('[oscal-api] request', { method, path, url, body: bodyPreview });

    const hdrs: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
    if (method !== 'GET' || init?.body) {
      hdrs['Content-Type'] = hdrs['Content-Type'] || 'application/json';
    }

    const res = await fetch(url, {
      headers: hdrs,
      signal: controller.signal,
      ...init,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      // eslint-disable-next-line no-console
      if (!init?.suppressErrorLog) {
        console.error('[oscal-api] response error', { method, path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      }
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    const ct = res.headers.get('content-type') || '';
    const out = (ct.includes('application/json') ? (await res.json()) : (await res.text())) as T;
    // eslint-disable-next-line no-console
    console.debug('[oscal-api] response ok', { method, path, status: res.status, ct });
    return out;
  } catch (err: any) {
    // Enhanced error logging for network/timeout issues
    if (err?.name === 'AbortError') {
      console.error('[oscal-api] request timeout', { method, path, url, timeoutMs });
      throw new Error(`Request timeout after ${timeoutMs}ms: ${method} ${path}`);
    }
    if (err?.message?.includes('Failed to fetch') || err?.message?.includes('NetworkError')) {
      console.error('[oscal-api] network error', { method, path, url, error: err?.message });
      throw new Error(`Network error: ${err?.message || 'Failed to fetch'}`);
    }
    // Re-throw with context if not already enhanced
    if (!err?.message?.includes(path)) {
      console.error('[oscal-api] request failed', { method, path, url, error: err?.message, stack: err?.stack });
    }
    throw err;
  } finally {
    clearTimeout(id);
  }
}

async function reqBlob(path: string, init?: (RequestInit & { suppressErrorLog?: boolean; timeoutMs?: number })): Promise<{ blob: Blob; contentType: string | null }> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), init?.timeoutMs ?? 300000);
  try {
    const url = `${BASE_URL}${path}`;
    const method = (init?.method || 'GET').toUpperCase();
    try {
      console.debug('[api] request(blob)', { method, path, url });
    } catch {}
    const hdrs: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
    const res = await fetch(url, {
      headers: hdrs,
      signal: controller.signal,
      ...(init || {}),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (!init?.suppressErrorLog) {
        console.error('[api] response error(blob)', { method, path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      }
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    const ct = res.headers.get('content-type');
    const b = await res.blob();
    try {
      console.debug('[api] response ok(blob)', { method, path, status: res.status, ct });
    } catch {}
    return { blob: b, contentType: ct };
  } finally {
    clearTimeout(id);
  }
}

// --------------------
// gh-senti endpoints
// --------------------
export const ghSentiApi = {
  sbom: async (owner: string, repo: string, ref?: string) => {
    const q = new URLSearchParams({ owner, repo });
    if (ref) q.set('ref', ref);
    // Prefer same-origin proxy (Vercel serverless) to avoid CORS in production
    try {
      const first = await reqDirect<any>(`/api/gh-sbom?${q.toString()}`, { headers: { Accept: 'application/json' }, timeoutMs: 50000 });
      const norm = (val: any) => {
        if (val && typeof val === 'object') return val;
        if (typeof val === 'string') { try { return JSON.parse(val); } catch { return val; } }
        return val;
      };

      const looksSbom = (o: any) => {
        try {
          if (!o || typeof o !== 'object') return false;
          if (Array.isArray((o as any).components) || Array.isArray((o as any).dependencies)) return true;
          if (Array.isArray((o as any).packages) || typeof (o as any).package_count === 'number') return true;
          if (typeof (o as any).bomFormat === 'string' || typeof (o as any).specVersion === 'string') return true;
          if ((o as any).metadata && ((o as any).metadata.component || (o as any).metadata.tools)) return true;
          return false;
        } catch { return false; }
      };
      const firstNorm = norm(first);
      if (looksSbom(firstNorm)) return firstNorm;
      // If proxy returned non-SBOM (e.g., dev server JS), try upstream directly
      try {
        const path = `/sbom/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`;
        const upstream = await reqGhSenti<any>(path, { headers: { Accept: 'application/json' }, timeoutMs: 50000, suppressErrorLog: false });
        return norm(upstream);
      } catch (e2: any) {
        // Include a hint that proxy returned non-sbom
        const m1 = typeof first === 'string' ? first.slice(0, 120) : '[non-sbom proxy payload]';
        const m2 = typeof e2?.message === 'string' ? e2.message : '';
        throw new Error([m1, m2].filter(Boolean).join(' | '));
      }
    } catch (e1: any) {
      // Fallback to direct upstream
      try {
        const path = `/sbom/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`;
        return await reqGhSenti<any>(path, { headers: { Accept: 'application/json' }, timeoutMs: 50000, suppressErrorLog: false });
      } catch (e2: any) {
        const m1 = typeof e1?.message === 'string' ? e1.message : '';
        const m2 = typeof e2?.message === 'string' ? e2.message : '';
        const combined = [m1, m2].filter(Boolean).join(' | ');
        throw new Error(combined || 'Failed to fetch SBOM from GitHub');
      }
    }
  },
};

// --------------------
// OSCAL Types
// --------------------

// Artifact types
export type OscalArtifactType = 'component-definition' | 'ssp' | 'sar' | 'poam';
export type OscalArtifactStatus = 'imported' | 'draft' | 'validated' | 'assessed';

export interface OscalArtifactListItem {
  id: string;
  type: OscalArtifactType;
  title: string;
  status: OscalArtifactStatus;
  ipfs_cid: string | null;
  blockchain_txid: string | null;
  created_at: string;
  updated_at: string;
}

export interface OscalArtifactDetail extends OscalArtifactListItem {
  description?: string;
  content: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface OscalArtifactsListResponse {
  total: number;
  page: number;
  limit: number;
  pages: number;
  artifacts: OscalArtifactListItem[];
}

export interface OscalImportRequest {
  oscal_json: Record<string, any>;
  artifact_type: OscalArtifactType;
  title?: string;
  description?: string;
}

export interface OscalImportResponse {
  success: boolean;
  artifact_id: string;
  message: string;
}

export interface OscalValidateRequest {
  oscal_json: Record<string, any>;
  model_type: OscalArtifactType;
}

export interface OscalValidateResponse {
  valid: boolean;
  model_type: string;
  errors: unknown[] | null;
  message: string;
}

// Assessment types
export interface OscalAssessRequest {
  artifact_id: string;
  framework: 'NIST-800-53' | 'FedRAMP' | string;
}

export interface OscalAssessResponse {
  assessment_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  message: string;
}

export interface OscalAssessmentStatusResponse {
  assessment_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  findings_count: number;
  started_at?: string;
  completed_at?: string;
}

// SAR types
export interface OscalSarRiskItem {
  risk: string;
  severity: 'high' | 'medium' | 'low';
}

export interface OscalSarResponse {
  assessment_id: string;
  artifact_id: string;
  framework: string;
  status: string;
  results: {
    risk_assessment: OscalSarRiskItem[];
    compliance_status: Record<string, 'pass' | 'fail'>;
    recommendations: string[];
  };
}

export interface OscalFinding {
  control_id: string;
  severity: 'high' | 'medium' | 'low';
  description: string;
  recommendation: string;
}

export interface OscalSarFindingsResponse {
  assessment_id: string;
  total_findings: number;
  findings: OscalFinding[];
}

// POA&M types
export interface OscalPoamCreateRequest {
  artifact_id: string;
  finding_id: string;
  title: string;
  description: string;
  risk_level: 'high' | 'medium' | 'low';
  severity: 'high' | 'medium' | 'low';
}

export interface OscalPoamCreateResponse {
  success: boolean;
  poam_id: string;
  message: string;
}

export interface OscalPoamListItem {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  status: 'open' | 'in_progress' | 'closed';
  completion_percentage: number;
  due_date: string | null;
  created_at: string;
  artifact_id?: string;
  finding_id?: string;
}

export interface OscalPoamListResponse {
  total: number;
  page: number;
  limit: number;
  items: OscalPoamListItem[];
}

export interface OscalPoamHistoryItem {
  action: string;
  timestamp: string;
  details: string;
}

export interface OscalPoamDetail extends OscalPoamListItem {
  finding_id: string;
  artifact_id: string;
  description: string;
  remediation_plan: string | null;
  assigned_to: string | null;
  updated_at: string;
  history: OscalPoamHistoryItem[];
}

export interface OscalPoamUpdateRequest {
  status?: 'open' | 'in_progress' | 'closed';
  completion_percentage?: number;
  remediation_plan?: string;
  due_date?: string;
  assigned_to?: string;
}

export interface OscalPoamHistoryResponse {
  poam_id: string;
  history: OscalPoamHistoryItem[];
}

// Blockchain proof types
export interface OscalProofResponse {
  artifact_id: string;
  blockchain?: string;
  transaction_id?: string;
  anchored_at?: string;
}

export interface OscalVerifyProofRequest {
  transaction_id: string;
}

export interface OscalVerifyProofResponse {
  artifact_id: string;
  transaction_id: string;
  verified: boolean;
  message: string;
}

// Export types
export interface OscalExportResponse {
  artifact_id: string;
  format: string;
  content: Record<string, any>;
  exported_at: string;
}

export interface OscalExportBundleResponse {
  artifact_count: number;
  format: string;
  bundle: Record<string, { type: string; title: string; content: Record<string, any> }>;
  exported_at: string;
}

// Share types
export interface OscalShareRequest {
  expiration_days?: number;
  permissions?: 'read' | 'read_write';
}

export interface OscalShareResponse {
  artifact_id: string;
  share_token: string;
  share_url: string;
  access_level: string;
  expires_at: string;
}

// Diff types
export interface OscalDiffResponse {
  artifact1_id: string;
  artifact2_id: string;
  identical: boolean;
  differences_count: number;
  differences: unknown[] | null;
}

// History types
export interface OscalHistoryItem {
  timestamp: string;
  action: string;
  user: string;
  details: string;
}

export interface OscalHistoryResponse {
  artifact_id: string;
  history: OscalHistoryItem[];
}

// Status types
export interface OscalStatusResponse {
  status: 'online' | 'offline';
  service: string;
  version: string;
  database: string;
  tables: string;
  endpoints_count: number;
  timestamp: string;
}

// --------------------
// OSCAL endpoints (poc-production)
// --------------------
export const oscalApi = {
  // Health & Status
  status: () => reqOscal<OscalStatusResponse>(`/api/oscal/status`),

  // Validation
  validate: (body: OscalValidateRequest) =>
    reqOscal<OscalValidateResponse>(`/api/oscal/validate`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Import
  import: (body: OscalImportRequest) =>
    reqOscal<OscalImportResponse>(`/api/oscal/import`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Artifacts CRUD
  artifacts: (params?: { type?: string; search?: string; page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.type) q.set('type', params.type);
    if (params?.search) q.set('search', params.search);
    if (params?.page != null) q.set('page', String(params.page));
    if (params?.limit != null) q.set('limit', String(params.limit));
    const qs = q.toString();
    return reqOscal<OscalArtifactsListResponse>(`/api/oscal/artifacts${qs ? `?${qs}` : ''}`);
  },

  artifact: (artifact_id: string) =>
    reqOscal<OscalArtifactDetail>(`/api/oscal/artifacts/${artifact_id}`),

  deleteArtifact: (artifact_id: string) =>
    reqOscal<{ success: boolean; message: string }>(`/api/oscal/artifacts/${artifact_id}`, {
      method: 'DELETE',
    }),

  // Assessment
  assess: (body: OscalAssessRequest) =>
    reqOscal<OscalAssessResponse>(`/api/oscal/assess`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  assessmentStatus: (assessment_id: string) =>
    reqOscal<OscalAssessmentStatusResponse>(`/api/oscal/assessment/${assessment_id}/status`),

  // SAR (Security Assessment Results)
  sar: (assessment_id: string) =>
    reqOscal<OscalSarResponse>(`/api/oscal/sar/${assessment_id}`),

  sarFindings: (assessment_id: string, params?: { severity?: 'high' | 'medium' | 'low' }) => {
    const q = new URLSearchParams();
    if (params?.severity) q.set('severity', params.severity);
    const qs = q.toString();
    return reqOscal<OscalSarFindingsResponse>(`/api/oscal/sar/${assessment_id}/findings${qs ? `?${qs}` : ''}`);
  },

  // POA&M (Plan of Action & Milestones)
  createPoam: (body: OscalPoamCreateRequest) =>
    reqOscal<OscalPoamCreateResponse>(`/api/oscal/poam/from-finding`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listPoam: (params?: { page?: number; limit?: number; artifact_id?: string }) => {
    const q = new URLSearchParams();
    if (params?.page != null) q.set('page', String(params.page));
    if (params?.limit != null) q.set('limit', String(params.limit));
    if (params?.artifact_id) q.set('artifact_id', params.artifact_id);
    const qs = q.toString();
    return reqOscal<OscalPoamListResponse>(`/api/oscal/poam${qs ? `?${qs}` : ''}`);
  },

  getPoam: (poam_id: string) =>
    reqOscal<OscalPoamDetail>(`/api/oscal/poam/${poam_id}`),

  updatePoam: (poam_id: string, body: OscalPoamUpdateRequest) =>
    reqOscal<{ success: boolean; message: string }>(`/api/oscal/poam/${poam_id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  poamHistory: (poam_id: string) =>
    reqOscal<OscalPoamHistoryResponse>(`/api/oscal/poam/${poam_id}/history`),

  // Blockchain Proofs
  proofs: (artifact_id: string) =>
    reqOscal<OscalProofResponse>(`/api/oscal/proofs/${artifact_id}`, { suppressErrorLog: true }),

  verifyProof: (artifact_id: string, body: OscalVerifyProofRequest) =>
    reqOscal<OscalVerifyProofResponse>(`/api/oscal/proofs/${artifact_id}/verify`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Export
  exportArtifact: (artifact_id: string, format: 'json' | 'xml' | 'yaml' = 'json') =>
    reqOscal<OscalExportResponse>(`/api/oscal/export/${artifact_id}?format=${encodeURIComponent(format)}`),

  exportBundle: (artifact_ids: string[], format: 'json' | 'xml' | 'yaml' = 'json') => {
    const q = new URLSearchParams();
    q.set('format', format);
    q.set('artifacts', artifact_ids.join(','));
    return reqOscal<OscalExportBundleResponse>(`/api/oscal/export/bundle?${q.toString()}`);
  },

  // Sharing
  share: (artifact_id: string, body?: OscalShareRequest) =>
    reqOscal<OscalShareResponse>(`/api/oscal/share/${artifact_id}`, {
      method: 'POST',
      body: JSON.stringify(body || { expiration_days: 7, permissions: 'read' }),
    }),

  // Diff & History
  diff: (artifact_id_1: string, artifact_id_2: string) =>
    reqOscal<OscalDiffResponse>(`/api/oscal/diff/${artifact_id_1}/${artifact_id_2}`),

  history: (artifact_id: string) =>
    reqOscal<OscalHistoryResponse>(`/api/oscal/history/${artifact_id}`),
};
// Minimal request helper for gh-senti base
async function reqGhSenti<T>(path: string, init?: (RequestInit & { suppressErrorLog?: boolean; timeoutMs?: number })): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), init?.timeoutMs ?? 50000);
  try {
    const url = `${GH_SENTI_BASE_URL}${path}`;
    const method = (init?.method || 'GET').toUpperCase();
    try {
      const bodyPreview = init?.body ? (typeof init.body === 'string' ? `${init.body.length}b` : 'body') : '—';
      console.debug('[gh-senti] request', { method, path, url, body: bodyPreview });
    } catch {}

    const res = await fetch(url, { signal: controller.signal, ...init });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (!init?.suppressErrorLog) {
        console.error('[gh-senti] response error', { method, path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      }
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    const ct = res.headers.get('content-type') || '';
    let out: any;
    const looksJson = /application\/json|text\/json|text\/javascript/i.test(ct);
    if (looksJson) {
      try {
        out = await res.json();
      } catch {
        const t = await res.text();
        try { out = JSON.parse(t); } catch { out = t; }
      }
    } else {
      const t = await res.text();
      try { out = JSON.parse(t); } catch { out = t; }
    }
    try { console.debug('[gh-senti] response ok', { method, path, status: res.status, ct }); } catch {}
    return out as T;
  } finally {
    clearTimeout(id);
  }
}

// FEEDBACK service: URL-encoded helper to reduce CORS preflight risk
async function reqFeedbackUrlEncoded<T>(path: string, body: Record<string, string>, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 20000);
  try {
    const url = `${FEEDBACK_BASE_URL}${path}`;
    const payload = new URLSearchParams(body).toString();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(init?.headers || {}) },
      body: payload,
      signal: controller.signal,
      ...(init || {}),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error('[feedback-api] response error(urlencoded)', { path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(id);
  }
}

async function reqFeedback<T>(path: string, init?: (RequestInit & { suppressErrorLog?: boolean; timeoutMs?: number })): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), init?.timeoutMs ?? 20000);
  try {
    const url = `${FEEDBACK_BASE_URL}${path}`;
    const method = (init?.method || 'GET').toUpperCase();
    try {
      const bodyPreview = init?.body ? (typeof init.body === 'string' ? `${init.body.length}b` : 'body') : '—';
      console.debug('[feedback-api] request', { method, path, url, body: bodyPreview });
    } catch {}

    const hdrs: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
    // Always prefer JSON for feedback endpoints
    hdrs['Accept'] = hdrs['Accept'] || 'application/json';
    if (method !== 'GET' || init?.body) {
      hdrs['Content-Type'] = 'application/json';
    }

    // Serialize non-string bodies to JSON exactly once; if a string is provided, try to dequote double-encoded JSON
    let bodyOut = init?.body as any;
    if (method !== 'GET' && bodyOut != null) {
      if (typeof bodyOut === 'string') {
        const t = bodyOut.trim();
        try {
          const p1 = JSON.parse(t);
          if (typeof p1 === 'string') {
            try {
              const p2 = JSON.parse(p1);
              if (p2 && typeof p2 === 'object') bodyOut = JSON.stringify(p2);
              else bodyOut = JSON.stringify(p1);
            } catch { bodyOut = JSON.stringify(p1); }
          } else if (p1 && typeof p1 === 'object') {
            bodyOut = JSON.stringify(p1);
          } else {
            bodyOut = t; // simple primitive string; keep as-is
          }
        } catch {
          // Not JSON; keep as-is
          bodyOut = t;
        }
      } else {
        try { bodyOut = JSON.stringify(bodyOut); } catch {}
      }
    }

    const { headers: _ignoredHeaders, ...restInit } = (init || {}) as any;
    let didRetry = false;
    const doFetch = async (bodyVal: any) => fetch(url, {
      headers: hdrs,
      signal: controller.signal,
      ...restInit,
      body: bodyVal,
    });
    let res = await doFetch(bodyOut);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      // One-time retry for Pydantic v2 422 when body was treated as a string
      if (!didRetry && res.status === 422 && /model_attributes_type/.test(text || '') && typeof (init?.body) === 'string') {
        didRetry = true;
        try {
          const t = String(init?.body || '').trim();
          // Try to dequote and resend
          let fixed: any = t;
          try {
            const p1 = JSON.parse(t);
            if (typeof p1 === 'string') {
              const p2 = JSON.parse(p1);
              fixed = JSON.stringify(p2);
            } else if (p1 && typeof p1 === 'object') {
              fixed = JSON.stringify(p1);
            }
          } catch {}
          res = await doFetch(fixed);
          if (res.ok) {
            const ct2 = res.headers.get('content-type') || '';
            const out2 = (ct2.includes('application/json') ? (await res.json()) : (await res.text())) as T;
            try { console.debug('[feedback-api] retry fixed 422'); } catch {}
            return out2;
          }
        } catch {}
      }
      if (!init?.suppressErrorLog) {
        console.error('[feedback-api] response error', { method, path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      }
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    const ct = res.headers.get('content-type') || '';
    const out = (ct.includes('application/json') ? (await res.json()) : (await res.text())) as T;
    try { console.debug('[feedback-api] response ok', { method, path, status: res.status, ct }); } catch {}
    return out;
  } finally {
    clearTimeout(id);
  }
}

// Direct request without prefixing BASE_URL. Useful for hitting the Vite dev proxy on same-origin.
async function reqDirect<T>(url: string, init?: (RequestInit & { suppressErrorLog?: boolean; timeoutMs?: number })): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), init?.timeoutMs ?? 20000);
  try {
    const method = (init?.method || 'GET').toUpperCase();
    try {
      const bodyPreview = init?.body ? (typeof init.body === 'string' ? `${init.body.length}b` : 'body') : '—';
      console.debug('[api] request', { method, path: url, url, body: bodyPreview });
    } catch {}

    const hdrs: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
    if (method !== 'GET' || init?.body) {
      hdrs['Content-Type'] = hdrs['Content-Type'] || 'application/json';
    }

    const res = await fetch(url, {
      headers: hdrs,
      signal: controller.signal,
      ...init,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (!init?.suppressErrorLog) {
        console.error('[api] response error', { method, path: url, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      }
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    const ct = res.headers.get('content-type') || '';
    let out: any;
    const looksJson = /application\/json|text\/json|text\/javascript/i.test(ct);
    if (looksJson) {
      try {
        out = await res.json();
      } catch {
        const t = await res.text();
        try { out = JSON.parse(t); } catch { out = t; }
      }
    } else {
      const t = await res.text();
      try { out = JSON.parse(t); } catch { out = t; }
    }
    try {
      console.debug('[api] response ok', { method, path: url, status: res.status, ct });
    } catch {}
    return out as T;
  } finally {
    clearTimeout(id);
  }
}

// --------------------
// Feedback endpoints
// --------------------
export interface FeedbackCreateRequest {
  report_id?: number | null;
  rating: number;
  nps_rating?: number | null;
  comment?: string | null;
  source?: string | null;
}
export interface FeedbackResponse {
  id: number;
  user_id?: string;
  report_id?: number | null;
  rating: number;
  nps_rating?: number | null;
  comment?: string | null;
  source?: string | null;
  consent?: boolean;
  consented_at?: string | null;
  created_at?: string;
  updated_at?: string;
}
export interface ConsentResponse { ok: boolean; consent: boolean }
export interface MintNftResponse {
  nft_proof_id: number;
  status: string;
  token_id: string | number | null;
  tx_hash: string | null;
  chain: string | null;
  explorer_asset: string | null;
  explorer_tx: string | null;
  minted_at: string | null;
  error_code: string | null;
}
export type NftStatusResponse = MintNftResponse;
export interface AdminFeedbackItem {
  id: number;
  user_email: string;
  display_name?: string | null;
  report_id?: number | null;
  upload_type?: string | null;
  rating: number;
  nps_rating?: number | null;
  comment?: string | null;
  consent?: boolean;
  created_at?: string;
}
export interface AdminFeedbackListResponse {
  items: AdminFeedbackItem[];
  pagination?: { total: number; page: number; page_size: number };
}
export type TestimonialsResponse = AdminFeedbackItem[];

export const feedbackApi = {
  health: () => reqFeedback<{ status: string }>(`/health`),

  create: (body: FeedbackCreateRequest, userEmail: string) =>
    reqFeedback<FeedbackResponse>(`/v1/feedback`, {
      method: 'POST',
      headers: { 'X-User-Email': userEmail },
      body: body as any,
    }),

  update: (id: number | string, body: Partial<FeedbackCreateRequest>, userEmail: string) =>
    reqFeedback<FeedbackResponse>(`/v1/feedback/${id}`, {
      method: 'PATCH',
      headers: { 'X-User-Email': userEmail },
      body: body as any,
    }),

  consent: (id: number | string, consent: boolean, userEmail: string) =>
    reqFeedback<ConsentResponse>(`/v1/feedback/${id}/consent`, {
      method: 'POST',
      headers: { 'X-User-Email': userEmail },
      body: { consent } as any,
    }),

  mintNft: (id: number | string, userEmail: string) =>
    reqFeedback<MintNftResponse>(`/v1/feedback/${id}/mint-nft`, {
      method: 'POST',
      headers: { 'X-User-Email': userEmail },
    }),

  nftStatus: (id: number | string, userEmail: string) =>
    reqFeedback<NftStatusResponse>(`/v1/feedback/${id}/nft`, {
      method: 'GET',
      headers: { 'X-User-Email': userEmail },
    }),

  admin: {
    list: (
      params: { min_rating?: number; upload_type?: string; consent_only?: boolean; page?: number; page_size?: number } = {},
      adminApiKey: string,
    ) => {
      const q = new URLSearchParams();
      if (params.min_rating != null) q.set('min_rating', String(params.min_rating));
      if (params.upload_type) q.set('upload_type', params.upload_type);
      if (params.consent_only != null) q.set('consent_only', String(params.consent_only));
      if (params.page != null) q.set('page', String(params.page));
      if (params.page_size != null) q.set('page_size', String(params.page_size));
      const qs = q.toString();
      return reqFeedback<AdminFeedbackListResponse>(`/v1/admin/feedback${qs ? `?${qs}` : ''}`, {
        headers: { 'X-Admin-API-Key': adminApiKey },
      });
    },
    testimonials: (adminApiKey: string) =>
      reqFeedback<TestimonialsResponse>(`/v1/admin/testimonials`, { headers: { 'X-Admin-API-Key': adminApiKey } }),
  },
};

// Artifacts
export interface UploadArtifactResponse {
  artifact_id: string;
  artifact_hash: string;
  type: 'sbom' | 'smart_contract' | string;
  status: string;
  filename: string;
  dependencies_count?: number;
}
export interface ProfileItem { id: string; name: string; description: string; controls_count: number }
export interface ProfilesResponse { profiles: ProfileItem[] }
export interface ArtifactsListResponse { artifacts: ArtifactListItem[]; count: number }
export interface ArtifactListItem { artifact_id: string; type: 'sbom'|'smart_contract'|string; filename: string; hash: string; description?: string }
export interface ArtifactDetailsResponse extends ArtifactListItem { created_at?: string; size_bytes?: number; format?: string }

// Verification
export interface SubmitVerificationResponse { verification_request_id: string; status: 'submitted'|string; artifact_hash: string }
export interface VerificationStatusResponse {
  request_id?: string;
  artifact_hash?: string;
  status: 'pending'|'completed'|'failed'|'unknown'|string;
  progress?: number;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
  blockchain_txn_id?: string | null;
  oscal_cid?: string | null;
  registry_app_id?: number | string | null;
  status_code?: 0 | 1 | 2;
}
export interface ReportsResponse {
  artifact_hash: string;
  verified?: { directory_cid: string; directory_url: string; component_definition?: string; assessment_plan?: string; assessment_results?: string; poam?: string };
  initial?: ReportsResponse['verified'];
  // Some environments return a combined bundle directory alongside verified/initial
  bundle?: ReportsResponse['verified'];
}
export interface BlockchainIntegrationResponse {
  request_id: string;
  status: 'success' | 'error';
  artifact_hash: string;
  profile_id: string;
  oscal_cid?: string;
  oscal_url?: string;
  // Some environments also return a bundle directory of OSCAL outputs
  oscal_bundle_cid?: string;
  oscal_bundle_url?: string;
  registry_app_id?: number | string;
  oracle_app_id?: number | string;
  registry_tx_id?: string;
  registry_tx_url?: string;
  oracle_tx_id?: string;
  oracle_tx_url?: string;
  compliance_score?: number;
  message?: string;
}

// Composite poll-friendly verification summary
export interface VerificationSummaryResponse {
  artifact_hash: string;
  request_id?: string;
  overall_status?: string;
  steps?: Array<{
    name: string;
    status: string;
    // optional step-specific data
    score?: number;
    controls_passed?: number;
    controls_failed?: number;
    initial_oscal_cid?: string;
    verified_oscal_cid?: string;
    initial_oscal_url?: string;
    verified_oscal_url?: string;
    registry_tx_id?: string | null;
    registry_tx_url?: string | null;
    oracle_tx_id?: string | null;
    oracle_tx_url?: string | null;
  }>;
  ai?: { score?: number; controls_passed?: number; controls_failed?: number };
  oscal?: {
    initial_cid?: string; initial_url?: string;
    verified_cid?: string; verified_url?: string;
    bundle_cid?: string; bundle_url?: string;
    children?: unknown[];
  };
  chain?: {
    registry_app_id?: number | string;
    oracle_app_id?: number | string;
    registry_tx_id?: string | null; registry_tx_url?: string | null;
    oracle_tx_id?: string | null; oracle_tx_url?: string | null;
    onchain_status?: string | null;
  };
  updated_at?: string;
}

// IPFS
export interface IpfsPinResponse { cid: string; url: string; alt_url?: string }
export interface IpfsResolveResponse { cid: string; url: string; alt_url: string }

// Controls
export interface ControlItem { id: string; title: string; category: string; criticality: 'low'|'medium'|'high'|string }
export interface ControlsListResponse { items: ControlItem[]; total: number }
export interface ControlFamily { key: string; count: number }
export interface ControlFamiliesResponse { families: ControlFamily[] }
export interface RecommendedControl extends ControlItem { relevance_score: number }
export interface ControlsRecommendResponse { items: RecommendedControl[]; total: number }

// Auditor
export interface AuditorSearchItem { artifact_hash: string; company_name?: string; verification_id?: string; profile_id?: string; status?: string; created_at?: string }
export interface AuditorSearchResponse { items: AuditorSearchItem[]; total?: number }
export interface AuditorStatusResponse { artifact_hash: string; registry_app_id: number | string; status_code: 0|1|2; status: string }
export interface AuditorVerifyResponse { verified: boolean; artifact_hash: string; blockchain_proof?: { registry_tx_id?: string; oracle_tx_id?: string; network?: string }; oscal_documents?: { component_definition?: string; assessment_plan?: string; assessment_results?: string; poam?: string } }
export interface AuditorOscalResponse { urls: { component_definition?: string; assessment_plan?: string; assessment_results?: string; poam?: string } }
export interface AuditTrailEvent { id: string; timestamp: string; action: string; metadata?: Record<string, unknown> }
export interface AuditTrailResponse { company_id: string; history: AuditTrailEvent[]; compliance_trend?: number[]; verifications?: string[] }

// Supabase helper (centralized error handling)
export async function supabaseGuard<T>(
  action: Promise<{ data: T | null; error: unknown }>,
  opts?: { label?: string; silent?: boolean }
): Promise<T> {
  const label = opts?.label || 'supabase';
  const { data, error } = await action;
  if (error) {
    const msg = typeof (error as any)?.message === 'string' ? (error as any).message : String(error);
    try { if (!opts?.silent) console.error(`[${label}]`, msg); } catch {}
    throw new Error(msg);
  }
  if (data == null) {
    const msg = `[${label}] empty result`;
    try { if (!opts?.silent) console.error(msg); } catch {}
    throw new Error(msg);
  }
  return data as T;
}

// --------------------
// Core request helpers
// --------------------
async function req<T>(path: string, init?: (RequestInit & { suppressErrorLog?: boolean; timeoutMs?: number })): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), init?.timeoutMs ?? 20000);
  try {
    const url = `${BASE_URL}${path}`;
    const method = (init?.method || 'GET').toUpperCase();
    try {
      const bodyPreview = init?.body ? (typeof init.body === 'string' ? `${init.body.length}b` : 'body') : '—';
      // eslint-disable-next-line no-console
      console.debug('[api] request', { method, path, url, body: bodyPreview });
    } catch {}

    const hdrs: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
    if (method !== 'GET' || init?.body) {
      hdrs['Content-Type'] = hdrs['Content-Type'] || 'application/json';
    }

    const res = await fetch(url, {
      headers: hdrs,
      signal: controller.signal,
      ...init,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      // eslint-disable-next-line no-console
      if (!init?.suppressErrorLog) {
        console.error('[api] response error', { method, path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      }
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    const ct = res.headers.get('content-type') || '';
    const out = (ct.includes('application/json') ? (await res.json()) : (await res.text())) as T;
    try {
      // eslint-disable-next-line no-console
      console.debug('[api] response ok', { method, path, status: res.status, ct });
    } catch {}
    return out;
  } finally {
    clearTimeout(id);
  }
}

async function reqForm<T>(path: string, form: FormData, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 300000);
  try {
    const url = `${BASE_URL}${path}`;
    try {
      console.debug('[api] request(form)', { method: 'POST', path, url });
    } catch {}
    const res = await fetch(url, {
      method: 'POST',
      body: form,
      signal: controller.signal,
      ...(init || {}),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error('[api] response error(form)', { path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    try {
      console.debug('[api] response ok(form)', { path, status: res.status });
    } catch {}
    return (await res.json()) as T;
  } finally {
    clearTimeout(id);
  }
}

async function reqUrlEncoded<T>(path: string, body: Record<string, string>, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 20000);
  try {
    const url = `${BASE_URL}${path}`;
    const payload = new URLSearchParams(body).toString();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(init?.headers || {}) },
      body: payload,
      signal: controller.signal,
      ...(init || {}),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      // eslint-disable-next-line no-console
      console.error('[api] response error(urlencoded)', { path, status: res.status, statusText: res.statusText, body: text.slice(0, 500) });
      throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ''}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(id);
  }
}

// --------------------
// Artifacts endpoints
// --------------------
export const artifactsApi = {
  upload: (file: File, description?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (description) fd.append('description', description);
    return reqForm<UploadArtifactResponse>(`/api/v1/artifacts/upload`, fd);
  },
  list: () => req<ArtifactsListResponse>(`/api/v1/artifacts/`),
  details: (artifact_id: string) => req<ArtifactDetailsResponse>(`/api/v1/artifacts/${artifact_id}`),
  profiles: async () => {
    try {
      return await req<ProfilesResponse>(`/api/v1/artifacts/profiles`, { suppressErrorLog: true });
    } catch (e: any) {
      const msg = String(e?.message || e);
      // Fallback if profiles path is shadowed by /artifacts/{artifact_id} or not present
      if (/\b404\b/.test(msg) || /Artifact not found/i.test(msg)) {
        try {
          return await req<ProfilesResponse>(`/api/baselines`, { suppressErrorLog: true });
        } catch (e2: any) {
          const msg2 = String(e2?.message || e2);
          if (/\b404\b/.test(msg2) || /Not Found/i.test(msg2)) {
            // Return empty list so UI uses local fallback without error noise
            return { profiles: [] } as ProfilesResponse;
          }
          throw e2;
        }
      }
      throw e;
    }
  },
  baselines: () => req<ProfilesResponse>(`/api/baselines`), // alias
};

// --------------------
// Verification endpoints
// --------------------
export const verificationApi = {
  // Company portal flow (alias submit)
  submit: (artifact_id: string, profile_id: string, wallet_address: string) =>
    reqUrlEncoded<SubmitVerificationResponse>(`/api/verify`, { artifact_id, profile_id, wallet_address }),

  // Versioned endpoints
  // removed: request-scoped status/results endpoints per product decision

  // On-chain status and reports by artifact hash
  status: (artifact_hash: string) => req<AuditorStatusResponse>(`/api/v1/verification/status/${artifact_hash}`),
  reports: (artifact_hash: string) => req<ReportsResponse>(`/api/v1/verification/reports/${artifact_hash}`),
  summary: (artifact_hash: string) => req<VerificationSummaryResponse>(`/api/v1/verification/summary/${artifact_hash}`),

  // Full blockchain integration
  blockchainIntegration: (payload: {
    artifact_data: {
      hash: string; name: string; description?: string; type: string; format?: string; content?: string; analysis_results?: Record<string, unknown>
    };
    profile_id: string;
    skip_oracle?: boolean;
  }) => req<BlockchainIntegrationResponse>(`/api/v1/verification/blockchain-integration`, { method: 'POST', body: JSON.stringify(payload) }),

  submitByArtifact: async (artifact_id: string, profile_id: string, skipOracle = false) => {
    const base = `/api/v1/verification/blockchain-integration/by-artifact/${artifact_id}`;
    const payload: any = { profile_id, baseline: 'high', skip_oracle: Boolean(skipOracle) };
    try {
      return await req<BlockchainIntegrationResponse>(
        base,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          timeoutMs: 300000,
        }
      );
    } catch (e: any) {
      const msg = String(e?.message || e || '');
      // Safari/Network transient errors often surface as TypeError: Load failed / Failed to fetch
      if (/Load failed|Failed to fetch|NetworkError|network connection was lost/i.test(msg)) {
        // Fallback through Vite dev proxy if available
        return await reqDirect<BlockchainIntegrationResponse>(
          `/dev-proxy${base}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            timeoutMs: 280000,
            suppressErrorLog: true,
          } as any
        );
      }
      throw e;
    }
  },

  // Request-scoped results (authoritative)
  results: (request_id: string) => req<any>(`/api/v1/verification/${request_id}/results`, { timeoutMs: 300000 }),

  // Request-scoped download (usually a zip)
  download: (request_id: string) => reqBlob(`/api/v1/verification/${request_id}/download`, { timeoutMs: 300000 }),

  // Generate FedRAMP POA&M CSV and pin to IPFS
  poamFedramp: (body: any) => req<any>(`/api/v1/verification/poam/fedramp`, { method: 'POST', body: JSON.stringify(body), timeoutMs: 300000 }),

  // Aggregated dashboard view model for auditors
  auditorDashboard: (artifact_hash: string, prefer_gateway?: string) => {
    const qs = prefer_gateway ? `?prefer_gateway=${encodeURIComponent(prefer_gateway)}` : '';
    return req<any>(`/api/v1/verification/auditor/dashboard/${artifact_hash}${qs}`, { timeoutMs: 300000 });
  },
};

// --------------------
// IPFS endpoints
// --------------------
export const ipfsApi = {
  pinJson: (name: string, artifact_hash: string, data: unknown) =>
    req<IpfsPinResponse>(`/api/v1/ipfs/pin-json`, { method: 'POST', body: JSON.stringify({ name, artifact_hash, data }) }),
  pinFile: (file: File, artifact_hash: string, name?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('artifact_hash', artifact_hash);
    if (name) fd.append('name', name);
    return reqForm<IpfsPinResponse>(`/api/v1/ipfs/pin-file`, fd);
  },
  resolve: (cid: string) => req<IpfsResolveResponse>(`/api/v1/ipfs/resolve/${cid}`),
};

// --------------------
// Controls endpoints
// --------------------
export const controlsApi = {
  families: () => req<ControlFamiliesResponse>(`/api/v1/controls/families`),
  list: (params?: { family?: string; limit?: number; q?: string; field?: string }) => {
    const p = params || {};
    const q = new URLSearchParams();
    if (p.family) q.set('family', p.family);
    if (p.limit != null) q.set('limit', String(p.limit));
    if (p.q) q.set('q', p.q);
    if (p.field) q.set('field', p.field);
    const qs = q.toString();
    return req<ControlsListResponse>(`/api/v1/controls${qs ? `?${qs}` : ''}`);
  },
  recommend: (artifact_text: string, limit = 5) =>
    req<ControlsRecommendResponse>(`/api/v1/controls/recommend`, { method: 'POST', body: JSON.stringify({ artifact_text, limit }) }),
};

// --------------------
// Auditor endpoints
// --------------------
export const auditorApi = {
  // On-chain status lookup
  status: (artifact_hash: string) => req<AuditorStatusResponse>(`/api/v1/auditor/status/${artifact_hash}`),

  // Verification summary (may be mock upstream if backend not fully wired)
  verify: (artifact_hash: string) => req<AuditorVerifyResponse>(`/api/v1/auditor/verify/${artifact_hash}`),

  // Search
  search: (params: { control_id?: string; artifact_hash?: string; company_name?: string; from_date?: string; to_date?: string; page?: number; page_size?: number }) => {
    const q = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && `${v}` !== '') q.set(k, String(v));
    });
    const qs = q.toString();
    return req<AuditorSearchResponse>(`/api/v1/auditor/search${qs ? `?${qs}` : ''}`);
  },

  // OSCAL links by verification id
  oscal: (verification_id: string) => req<AuditorOscalResponse>(`/api/v1/auditor/oscal/${verification_id}`),

  // Audit trail export
  auditTrail: (company_id: string) => req<AuditTrailResponse>(`/api/v1/auditor/audit-trail/${company_id}`),

  // Existing attestations endpoints (keeping for compatibility if used elsewhere)
  reports: (artifact_hash: string) => req<ReportsResponse>(`/api/v1/auditor/reports/${artifact_hash}`),
  attest: (body: { artifact_hash: string; auditor_id?: string; statement: string; evidence_url?: string; status?: string }) =>
    req<{ status: string; attestation: unknown }>(`/api/v1/auditor/attestations`, { method: 'POST', body: JSON.stringify(body) }),
  listAttestations: (artifact_hash: string) => req<{ artifact_hash: string; count: number; items: unknown[] }>(`/api/v1/auditor/attestations/${artifact_hash}`),
};

// --------------------
// Wallet auth (feedback service)
// --------------------
export const walletAuthApi = {
  challenge: (address: string) =>
    reqFeedback<{ nonce: string; message?: string; expires_in_seconds?: number }>(`/v1/auth/wallet_challenge`, {
      method: 'POST',
      body: { address } as any,
    }),
  verify: (address: string, nonce: string, signed_txn_b64: string) =>
    reqFeedback<{ token: string; address: string; email: string | null }>(`/v1/auth/wallet_verify`, {
      method: 'POST',
      body: { address, nonce, signed_txn_b64 } as any,
    }),
};

// --------------------
// NFT (JWT-based)
// --------------------
export const nftApi = {
  mint: (feedbackId: number | string, jwt: string, opts?: { address?: string; email?: string }) =>
    reqFeedback<MintNftResponse>(`/v1/feedback/${feedbackId}/mint-nft/direct`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        ...(opts?.email ? { 'X-User-Email': opts.email } : {}),
        ...(opts?.address ? { 'X-Wallet-Address': opts.address } : {}),
      },
      body: opts?.address ? ({ address: opts.address, wallet_address: opts.address } as any) : undefined,
    }),
  status: (feedbackId: number | string, jwt: string) =>
    reqFeedback<NftStatusResponse>(`/v1/feedback/${feedbackId}/nft`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${jwt}` },
    }),
  transfer: (assetId: number | string, jwt: string) =>
    reqFeedback<MintNftResponse>(`/v1/nft/${assetId}/transfer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
    }),
};

// --------------------
// Supabase Edge Function: NFT mint logging
// --------------------
export interface NftLogPayload {
  nft_proof_id: number | string;
  feedback_id: number | string;
  status?: string | null;
  token_id?: string | number | null;
  tx_hash?: string | null;
  chain?: string | null;
  explorer_asset?: string | null;
  explorer_tx?: string | null;
  minted_at?: string | null;
  error_code?: string | null;
}

export const nftLogApi = {
  logMint: async (payload: NftLogPayload) => {
    const { data, error } = await supabase.functions.invoke('log-nft-mint', { body: payload });
    if (error) throw error;
    return data as { ok: boolean } | null;
  },
};
