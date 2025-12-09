/**
 * OSCAL Export Utilities
 * Professional black and white themed PDF reports with CompliLedger branding
 */

import type { OscalFinding, OscalSarResponse, OscalPoamListItem } from './api';

export interface ExportOptions {
  assessmentSummary: boolean;
  riskAnalysis: boolean;
  detailedFindings: boolean;
  complianceStatus: boolean;
  recommendations: boolean;
}

export interface ExportData {
  artifactId: string;
  artifactTitle?: string;
  artifactHash?: string;
  assessmentId?: string;
  framework: string;
  sarResults: OscalSarResponse | null;
  findings: OscalFinding[];
  poamList: OscalPoamListItem[];
  complianceScore: number;
  passedControls: number;
  failedControls: number;
  highRiskCount: number;
  mediumRiskCount: number;
  lowRiskCount: number;
}

const getSeverityFillColor = (severity: string): string => {
  const s = String(severity || '').toLowerCase();
  if (s === 'critical' || s === 'high') return '#FEE2E2';
  if (s === 'medium') return '#FEF3C7';
  if (s === 'low') return '#DCFCE7';
  return '#F3F4F6';
};

const getSeverityTextColor = (severity: string): string => {
  const s = String(severity || '').toLowerCase();
  if (s === 'critical') return '#DC2626';
  if (s === 'high') return '#EA580C';
  if (s === 'medium') return '#D97706';
  if (s === 'low') return '#16A34A';
  return '#374151';
};

export function buildComprehensiveExportData(
  data: ExportData,
  options: ExportOptions
): Record<string, unknown> {
  const exportObj: Record<string, unknown> = {
    exportMetadata: {
      generatedAt: new Date().toISOString(),
      generatedBy: 'CompliLedger OSCAL Assessment System',
      version: '1.0.0',
      artifactId: data.artifactId,
      artifactTitle: data.artifactTitle || 'Unknown',
      artifactHash: data.artifactHash || 'N/A',
      assessmentId: data.assessmentId || 'N/A',
      framework: data.framework,
    },
  };

  if (options.assessmentSummary) {
    exportObj.assessmentSummary = {
      overallRiskRating: data.highRiskCount > 2 ? 'HIGH' : data.highRiskCount > 0 ? 'MEDIUM-HIGH' : 'LOW',
      totalFindings: data.findings.length,
      riskBreakdown: { high: data.highRiskCount, medium: data.mediumRiskCount, low: data.lowRiskCount },
      complianceScore: data.complianceScore,
      controlsEvaluated: data.passedControls + data.failedControls,
      controlsPassed: data.passedControls,
      controlsFailed: data.failedControls,
    };
  }

  if (options.detailedFindings) {
    exportObj.detailedFindings = data.findings.map((f) => ({
      controlId: f.control_id,
      severity: f.severity,
      description: f.description,
      recommendation: f.recommendation,
    }));
  }

  if (options.complianceStatus && data.sarResults?.results?.compliance_status) {
    exportObj.complianceStatus = {
      overallScore: data.complianceScore,
      controlDetails: Object.entries(data.sarResults.results.compliance_status).map(([control, status]) => ({
        controlId: control,
        status: status,
        passed: status === 'pass',
      })),
    };
  }

  if (options.recommendations && data.sarResults?.results?.recommendations) {
    exportObj.recommendations = { items: data.sarResults.results.recommendations };
  }

  if (data.poamList.length > 0) {
    exportObj.poamItems = data.poamList.map((item) => ({
      id: item.id,
      title: item.title,
      severity: item.severity,
      status: item.status,
      completionPercentage: item.completion_percentage,
    }));
  }

  return exportObj;
}

export function exportAsJson(data: ExportData, options: ExportOptions): void {
  const exportObj = buildComprehensiveExportData(data, options);
  const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `oscal-assessment-${data.artifactId.slice(0, 8)}.json`);
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const cacheKey = '__cl_logo_dataurl';
    const w = window as unknown as Record<string, string>;
    if (w[cacheKey]) return w[cacheKey];
    const r = await fetch('/Logo.png', { mode: 'cors' });
    if (r.ok) {
      const b = await r.blob();
      const logoDataUrl = await new Promise<string>((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ''));
        fr.onerror = () => resolve('');
        fr.readAsDataURL(b);
      });
      if (logoDataUrl) w[cacheKey] = logoDataUrl;
      return logoDataUrl;
    }
  } catch { /* ignore */ }
  return null;
}

export async function exportAsPdf(data: ExportData, options: ExportOptions): Promise<void> {
  const pdfMakeModule = await import('pdfmake/build/pdfmake');
  const pdfFontsModule = await import('pdfmake/build/vfs_fonts');

  const pm = (pdfMakeModule as unknown as { default?: unknown }).default || pdfMakeModule;
  const pmAny = pm as unknown as { vfs?: unknown; createPdf: (def: unknown) => { download: (name: string) => void } };
  const fontsAny = pdfFontsModule as unknown as { pdfMake?: { vfs?: unknown }; default?: { pdfMake?: { vfs?: unknown } } };

  if (fontsAny.pdfMake?.vfs) {
    pmAny.vfs = fontsAny.pdfMake.vfs;
  } else if (fontsAny.default?.pdfMake?.vfs) {
    pmAny.vfs = fontsAny.default.pdfMake.vfs;
  }

  const logoDataUrl = await loadLogoDataUrl();

  const findingsTableBody: unknown[][] = [[
    { text: 'Controls', style: 'tableHeader' },
    { text: 'Severity', style: 'tableHeader' },
    { text: 'Description', style: 'tableHeader' },
    { text: 'Recommendation', style: 'tableHeader' },
  ]];

  if (options.detailedFindings) {
    data.findings.slice(0, 200).forEach((f) => {
      findingsTableBody.push([
        { text: f.control_id || '—', margin: [0, 3, 0, 2] },
        { text: String(f.severity || '—'), margin: [0, 3, 0, 2], fillColor: getSeverityFillColor(f.severity || ''), color: getSeverityTextColor(f.severity || '') },
        { text: String(f.description || '—'), margin: [0, 3, 0, 2] },
        { text: String(f.recommendation || '—'), margin: [0, 3, 0, 2] },
      ]);
    });
  }

  const complianceTableBody: unknown[][] = [[
    { text: 'Control', style: 'tableHeader' },
    { text: 'Status', style: 'tableHeader' },
  ]];

  if (options.complianceStatus && data.sarResults?.results?.compliance_status) {
    Object.entries(data.sarResults.results.compliance_status).forEach(([control, status]) => {
      complianceTableBody.push([
        { text: control, margin: [0, 2, 0, 2] },
        { text: status === 'pass' ? '✓ Pass' : '✗ Fail', margin: [0, 2, 0, 2], color: status === 'pass' ? '#10B981' : '#EF4444', bold: true },
      ]);
    });
  }

  const headerCell = logoDataUrl
    ? { columns: [{ image: 'brand', width: 24, margin: [0, 0, 8, 0] }, { text: 'CompliLedger OSCAL Assessment Report', style: 'h1' }], columnGap: 8 }
    : { text: 'CompliLedger OSCAL Assessment Report', style: 'h1' };

  const content: unknown[] = [];

  content.push({
    table: { widths: ['*'], body: [[headerCell]] },
    layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 10, paddingBottom: () => 10 },
    fillColor: '#111827',
    margin: [0, 0, 0, 8]
  });

  content.push({
    table: {
      widths: ['auto', '*'],
      body: [
        [{ text: 'Generated:', style: 'kvKey' }, { text: new Date().toLocaleString(), style: 'kvVal' }],
        [{ text: 'Framework:', style: 'kvKey' }, { text: data.framework, style: 'kvVal' }],
        [{ text: 'Artifact:', style: 'kvKey' }, { text: data.artifactTitle || data.artifactId.slice(0, 32), style: 'kvVal' }],
      ]
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 12]
  });

  if (options.assessmentSummary) {
    content.push({
      table: {
        widths: ['*', '*', '*'],
        body: [
          [{ text: 'Score', style: 'panelKey' }, { text: 'Passed', style: 'panelKey' }, { text: 'Failed', style: 'panelKey' }],
          [
            { text: `${data.complianceScore}%`, style: 'panelBig', color: '#10B981' },
            { text: String(data.passedControls), style: 'panelBig', color: '#10B981' },
            { text: String(data.failedControls), style: 'panelBig', color: '#EF4444' }
          ]
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    });

    content.push({
      table: {
        widths: ['*', '*', '*', '*'],
        body: [
          [
            { text: 'High', style: 'panelKey', fillColor: '#FEE2E2' },
            { text: 'Medium', style: 'panelKey', fillColor: '#FEF3C7' },
            { text: 'Low', style: 'panelKey', fillColor: '#DCFCE7' },
            { text: 'Total', style: 'panelKey', fillColor: '#F3F4F6' }
          ],
          [
            { text: String(data.highRiskCount), style: 'panelMedium', color: '#DC2626', fillColor: '#FEE2E2' },
            { text: String(data.mediumRiskCount), style: 'panelMedium', color: '#D97706', fillColor: '#FEF3C7' },
            { text: String(data.lowRiskCount), style: 'panelMedium', color: '#16A34A', fillColor: '#DCFCE7' },
            { text: String(data.findings.length), style: 'panelMedium', color: '#111827', fillColor: '#F3F4F6' }
          ]
        ]
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 16]
    });
  }

  if (options.detailedFindings && findingsTableBody.length > 1) {
    content.push({ text: `Findings (${data.findings.length})`, style: 'h2', margin: [0, 16, 0, 8] });
    content.push({
      table: { headerRows: 1, widths: ['auto', 60, '*', '*'], body: findingsTableBody },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    });
  }

  if (options.complianceStatus && complianceTableBody.length > 1) {
    content.push({ text: 'Compliance Status', style: 'h2', margin: [0, 16, 0, 8] });
    content.push({
      table: { headerRows: 1, widths: ['*', 80], body: complianceTableBody },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12]
    });
  }

  if (options.recommendations && data.sarResults?.results?.recommendations) {
    content.push({ text: 'Recommendations', style: 'h2', margin: [0, 16, 0, 8] });
    data.sarResults.results.recommendations.forEach((rec: string, idx: number) => {
      content.push({
        columns: [
          { text: `${idx + 1}.`, width: 20, bold: true, color: '#111827' },
          { text: rec, width: '*' }
        ],
        margin: [0, 4, 0, 4]
      });
    });
  }

  const docDefinition: Record<string, unknown> = {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 50],
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          columns: [
            logoDataUrl ? { image: 'brand', width: 16 } : { text: '●', color: '#111827' },
            { text: 'CompliLedger', style: 'footerBrand' },
          ],
          columnGap: 6,
          margin: [36, 0, 8, 0],
        },
        { text: `Page ${currentPage} of ${pageCount}`, alignment: 'right', style: 'footerText', margin: [0, 0, 36, 0] },
      ],
      margin: [0, 12, 0, 0],
    }),
    content,
    styles: {
      h1: { fontSize: 18, bold: true, color: '#F9FAFB' },
      h2: { fontSize: 14, bold: true, color: '#111827' },
      kvKey: { fontSize: 10, bold: true, color: '#374151', margin: [0, 2, 8, 2] },
      kvVal: { fontSize: 10, color: '#111827', margin: [0, 2, 0, 2] },
      panelKey: { fontSize: 10, bold: true, color: '#374151', margin: [0, 4, 0, 2], alignment: 'center' },
      panelBig: { fontSize: 24, bold: true, alignment: 'center', margin: [0, 2, 0, 4] },
      panelMedium: { fontSize: 16, bold: true, alignment: 'center', margin: [0, 2, 0, 4] },
      tableHeader: { bold: true, fillColor: '#F3F4F6', color: '#111827', margin: [0, 4, 0, 4] },
      footerBrand: { fontSize: 9, color: '#6B7280' },
      footerText: { fontSize: 9, color: '#6B7280' },
    },
    defaultStyle: { font: 'Roboto', fontSize: 9, color: '#374151' },
  };

  if (logoDataUrl) {
    docDefinition.images = { brand: logoDataUrl };
  }

  const filename = `CompliLedger_OSCAL_Assessment_${data.artifactId.slice(0, 8)}.pdf`;
  pmAny.createPdf(docDefinition).download(filename);
}

export async function exportAsZip(
  data: ExportData,
  options: ExportOptions,
  format: 'json' | 'pdf' | 'both'
): Promise<void> {
  try {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    const timestamp = new Date().toISOString().split('T')[0];
    const folderName = `oscal-assessment-${data.artifactId.slice(0, 8)}-${timestamp}`;

    if (format === 'json' || format === 'both') {
      const exportObj = buildComprehensiveExportData(data, options);
      zip.file(`${folderName}/assessment-report.json`, JSON.stringify(exportObj, null, 2));
    }

    if (format === 'pdf' || format === 'both') {
      await exportAsPdf(data, options);
    }

    if (format === 'json') {
      const content = await zip.generateAsync({ type: 'blob' });
      downloadBlob(content, `${folderName}.zip`);
    }
  } catch {
    if (format === 'json' || format === 'both') {
      exportAsJson(data, options);
    }
    if (format === 'pdf' || format === 'both') {
      await exportAsPdf(data, options);
    }
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
