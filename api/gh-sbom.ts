import type { VercelRequest, VercelResponse } from '@vercel/node';

const GH_SENTI_BASE_URL = process.env.GH_SENTI_BASE_URL?.trim() || 'https://gh-senti-production.up.railway.app';

function setCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const ownerRaw = (req.query.owner as string | undefined) || '';
    const repoRaw = (req.query.repo as string | undefined) || '';

    const owner = String(ownerRaw || '').trim();
    const repo = String(repoRaw || '').trim();
    if (!owner || !repo) {
      return res.status(400).json({ error: 'Missing required parameters: owner and repo' });
    }

    const url = `${GH_SENTI_BASE_URL}/sbom/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const upstream = await fetch(url, { headers: { Accept: 'application/json' } });

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '');
      return res.status(upstream.status).json({ error: 'Upstream error', statusText: upstream.statusText, body: text.slice(0, 1000) });
    }

    const ct = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
    res.setHeader('Content-Type', ct);
    const body = await upstream.text();
    return res.status(200).send(body);
  } catch (e: any) {
    const msg = typeof e?.message === 'string' ? e.message : 'Failed to fetch';
    return res.status(502).json({ error: 'Proxy fetch failed', message: msg });
  }
}
