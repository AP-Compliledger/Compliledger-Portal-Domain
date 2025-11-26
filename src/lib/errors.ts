// Shared error helpers for user-friendly messaging across the app

export const MAX_WARN_BYTES = 15 * 1024 * 1024; // 15 MB friendly warning

export function normalizeErrorMessage(e: any): string {
  if (typeof e === 'string') return e;
  if (e && typeof e.message === 'string') return e.message;
  try { return JSON.stringify(e); } catch { return String(e); }
}

export function parseStatusTriple(msg: string): { code?: number; statusText?: string; body?: string } {
  try {
    const parts = String(msg || '').split(' | ');
    const last = parts[parts.length - 1] || msg;
    const m = last.match(/^(\d{3})\s+([^:]+)\s*:?(.*)$/s);
    if (!m) return { body: last };
    const code = parseInt(m[1], 10);
    const statusText = (m[2] || '').trim();
    const body = (m[3] || '').trim();
    return { code, statusText, body };
  } catch { return {}; }
}

export function explainGhSentiError(repo: string, raw: any): { title: string; description: string } {
  const msg = normalizeErrorMessage(raw);
  const { code, body } = parseStatusTriple(msg);
  if (code === 404) {
    if (/No dependencies? found in manifests/i.test(body) || /No dependency manifests/i.test(body)) {
      return { title: 'SBOM not available', description: 'This repository has no dependency manifests. Try specifying a branch (owner/repo@branch) or upload a file instead.' };
    }
    return { title: 'Repository not found', description: 'We could not find that repository or reference. Check the name and try again.' };
  }
  if (code === 403 || /rate limit|forbidden/i.test(body)) {
    return { title: 'Temporarily unavailable', description: 'GitHub is limiting access. Please wait a moment and try again.' };
  }
  if (/Load failed|Failed to fetch|Network/i.test(msg)) {
    return { title: 'Network issue', description: 'We could not reach the SBOM service. Please check your connection and retry.' };
  }
  if (/No SBOM content detected/i.test(msg)) {
    return { title: 'SBOM not available', description: 'The repository did not produce an SBOM. Ensure it contains supported manifests (e.g., package.json, requirements.txt, go.mod). Try specifying a branch (owner/repo@branch) or upload a file instead.' };
  }
  return { title: 'SBOM could not be generated', description: 'Please try again. You can also try specifying a branch (owner/repo@branch) or use the upload option.' };
}

export function explainGithubFileFetchError(status: number, statusText: string, rawInput?: string): string {
  if (status === 404) return 'We could not find that file. For GitHub, open the file and copy the “Raw” URL. Ensure it is public.';
  if (status === 403) return 'We do not have access to that file. For private repos, use owner/repo SBOM fetch instead.';
  if (!status) return 'Network error while fetching the file. Please check your connection and retry.';
  const ghHint = rawInput && /^https?:\/\/github\.com\//i.test(rawInput) ? ' For GitHub, use the “Raw” URL.' : '';
  return `We could not fetch the file.${ghHint}`.trim();
}

export function explainEdgeInvokeError(raw: any): { title: string; description: string; critical: boolean } {
  const msg = normalizeErrorMessage(raw);
  const isEdge = /Edge Function returned a non-2xx/i.test(msg) || /Edge Function/i.test(msg);
  const notFound = /404|Not Found/i.test(msg);
  if (isEdge || notFound) {
    return {
      title: 'Initialization service unavailable',
      description: 'We could not record this run in the background service. Your verification will still proceed. You can continue and retry later.',
      critical: false,
    };
  }
  return { title: 'Initialization failed', description: 'We could not start the initialization due to a service error. Please retry.', critical: true };
}

export function explainSubmitError(raw: any): { title: string; description: string } {
  const msg = normalizeErrorMessage(raw);
  const { code, body } = parseStatusTriple(msg);
  if (/Load failed|Failed to fetch|NetworkError|network connection was lost/i.test(msg)) {
    return { title: 'Network issue', description: 'We could not reach the verification service. Please check your connection and try again.' };
  }
  if (code) {
    if (code === 404 || code === 405 || code === 501) {
      return { title: 'Service unavailable', description: 'The verification endpoint is not available in this environment. Please try again later or verify your backend configuration.' };
    }
    if (code === 400 || code === 422) {
      return { title: 'Invalid request', description: 'Your request could not be processed. Ensure an artifact is uploaded and a valid profile is selected, then try again.' };
    }
    if (code >= 500) {
      return { title: 'Service error', description: 'The verification service encountered an error. Please retry in a moment.' };
    }
  }
  if (/rate limit|too many requests/i.test(body || msg)) {
    return { title: 'Temporarily rate limited', description: 'We are receiving too many requests. Please wait a moment and try again.' };
  }
  return { title: 'Verification failed', description: msg || 'Unexpected error while starting verification.' };
}

export function describeFileSizeTip(file: File): string | null {
  try {
    if (!file || typeof file.size !== 'number') return null;
    if (file.size >= MAX_WARN_BYTES) {
      const mb = Math.round((file.size / (1024 * 1024)) * 10) / 10;
      return `Large file detected (${mb} MB). Upload may take longer depending on your network speed.`;
    }
  } catch {}
  return null;
}

export function explainPasteUnsupported(raw: string, jsonErr?: any): string {
  const parts: string[] = [];
  parts.push('Paste a valid SBOM (JSON/CycloneDX) or Solidity smart contract source.');
  if (jsonErr) {
    const msg = normalizeErrorMessage(jsonErr);
    parts.push(`JSON parse error: ${msg}`);
  } else {
    parts.push('Tips: For JSON, ensure it starts with { or [ and is valid. For Solidity, include a pragma line like "pragma solidity ^0.8.0;".');
  }
  return parts.join(' ');
}

export function createSupportMailto(flow: string, summaryTitle: string, rawError: any, extras?: Record<string, unknown>): string {
  const to = 'support@compliledger.com';
  const dt = new Date().toISOString();
  const origin = (typeof window !== 'undefined' && window.location ? window.location.href : '') || '';
  const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '';
  const errMsg = normalizeErrorMessage(rawError);
  const errTxt = (rawError && (rawError.stack || '')) ? String((rawError as any).stack) : errMsg;
  const lines: string[] = [];
  lines.push(`Flow: ${flow}`);
  lines.push(`When: ${dt}`);
  lines.push(`Where: ${origin}`);
  if (extras) {
    Object.entries(extras).forEach(([k, v]) => {
      try { if (v != null && v !== '') lines.push(`${k}: ${String(v)}`); } catch {}
    });
  }
  lines.push('');
  lines.push('Summary');
  lines.push('-------');
  lines.push(summaryTitle || '');
  lines.push('');
  lines.push('Technical Details (for developers)');
  lines.push('----------------------------------');
  lines.push(errTxt || '(no error text)');
  lines.push('');
  lines.push('Environment');
  lines.push('-----------');
  lines.push(`User-Agent: ${ua}`);

  const subject = `[URGENT] ${flow} failed — ${summaryTitle}`.slice(0, 140);
  const body = encodeURIComponent(lines.join('\n'));
  const subj = encodeURIComponent(subject);
  return `mailto:${to}?subject=${subj}&body=${body}`;
}
