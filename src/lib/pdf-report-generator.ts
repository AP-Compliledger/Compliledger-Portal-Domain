import type { MockReport } from '@/data/mock-reports';

interface PDFGeneratorOptions {
  report: MockReport;
  artifactHash: string;
  artifactFilename?: string;
}

// Severity color mapping for PDF
const getSeverityColor = (severity: string): string => {
  const s = severity?.toLowerCase() || '';
  if (s === 'critical') return '#FEE2E2';
  if (s === 'high') return '#FFEDD5';
  if (s === 'medium') return '#FEF3C7';
  if (s === 'low') return '#DCFCE7';
  return '#F3F4F6';
};

// Status color mapping
const getStatusColor = (status: string): string => {
  const s = status?.toLowerCase() || '';
  if (s === 'pass') return '#10B981';
  if (s === 'fail') return '#EF4444';
  if (s === 'partial') return '#F59E0B';
  if (s === 'manual') return '#3B82F6';
  return '#6B7280';
};

// Score color based on value
const getScoreColor = (score: number): string => {
  if (score >= 80) return '#10B981';
  if (score >= 60) return '#F59E0B';
  return '#EF4444';
};

// Load and cache logo as data URL
let cachedLogoDataUrl: string | null = null;
async function loadLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;

  try {
    const response = await fetch('/Logo.png', { mode: 'cors' });
    if (!response.ok) return null;

    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        cachedLogoDataUrl = reader.result as string;
        resolve(cachedLogoDataUrl);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateComplianceReportPDF(
  options: PDFGeneratorOptions,
  mode: 'download' | 'open' = 'download'
): Promise<void> {
  const { report, artifactHash, artifactFilename } = options;

  // Dynamically import pdfmake
  let pdfMake: any;
  try {
    const pdfMakeMod = await import('pdfmake/build/pdfmake.js');
    pdfMake = pdfMakeMod?.default || pdfMakeMod;

    if (typeof window !== 'undefined') {
      (window as any).pdfMake = pdfMake;
    }

    // Load fonts
    const pdfFontsMod = await import('pdfmake/build/vfs_fonts.js');
    const pdfFonts: any = pdfFontsMod?.default || pdfFontsMod;
    const fontsVfs = pdfFonts?.pdfMake?.vfs || pdfFonts?.vfs || pdfMake?.vfs;

    if (fontsVfs) {
      pdfMake.vfs = fontsVfs;
      if (typeof window !== 'undefined' && (window as any).pdfMake) {
        (window as any).pdfMake.vfs = fontsVfs;
      }
    }
  } catch (err) {
    console.error('Failed to load pdfmake:', err);
    throw new Error('PDF generation library failed to load');
  }

  // Load logo
  const logoDataUrl = await loadLogoDataUrl();

  // Build controls table
  const controlsTableBody: any[][] = [[
    { text: 'Control', style: 'tableHeader' },
    { text: 'Status', style: 'tableHeader' },
    { text: 'Severity', style: 'tableHeader' },
    { text: 'Score', style: 'tableHeader' },
  ]];

  report.controls.forEach((ctrl) => {
    controlsTableBody.push([
      {
        stack: [
          { text: ctrl.title, bold: true, fontSize: 9 },
          { text: ctrl.controlId, fontSize: 7, color: '#6B7280', margin: [0, 2, 0, 0] }
        ],
        margin: [0, 4, 0, 4]
      },
      {
        text: ctrl.status,
        color: getStatusColor(ctrl.status),
        bold: true,
        fontSize: 9,
        margin: [0, 6, 0, 4]
      },
      {
        text: ctrl.severity,
        fillColor: getSeverityColor(ctrl.severity),
        fontSize: 9,
        margin: [4, 6, 4, 4]
      },
      {
        text: `${ctrl.score}`,
        color: getScoreColor(ctrl.score),
        bold: true,
        alignment: 'center',
        fontSize: 10,
        margin: [0, 6, 0, 4]
      },
    ]);
  });

  // Build findings table
  const findingsTableBody: any[][] = [[
    { text: 'Finding', style: 'tableHeader' },
    { text: 'Severity', style: 'tableHeader' },
    { text: 'Status', style: 'tableHeader' },
    { text: 'Recommendation', style: 'tableHeader' },
  ]];

  report.findings.forEach((finding) => {
    findingsTableBody.push([
      {
        stack: [
          { text: finding.title, bold: true, fontSize: 9 },
          { text: finding.summary, fontSize: 8, color: '#4B5563', margin: [0, 2, 0, 0] }
        ],
        margin: [0, 4, 0, 4]
      },
      {
        text: finding.severity,
        fillColor: getSeverityColor(finding.severity),
        fontSize: 9,
        margin: [4, 6, 4, 4]
      },
      {
        text: finding.status,
        color: getStatusColor(finding.status),
        bold: true,
        fontSize: 9,
        margin: [0, 6, 0, 4]
      },
      {
        text: finding.recommendation?.shortFix || '—',
        fontSize: 8,
        margin: [0, 4, 0, 4]
      },
    ]);
  });

  // Build red flags section if present
  const redFlagsContent: any[] = [];
  if (report.redFlags && report.redFlags.length > 0) {
    redFlagsContent.push(
      { text: 'Red Flags', style: 'sectionHeader', margin: [0, 20, 0, 10] }
    );

    report.redFlags.forEach((rf) => {
      redFlagsContent.push({
        table: {
          widths: ['*'],
          body: [[
            {
              stack: [
                {
                  columns: [
                    { text: rf.type, bold: true, fontSize: 10 },
                    { text: rf.severity, fontSize: 9, fillColor: getSeverityColor(rf.severity), alignment: 'right', width: 'auto' }
                  ]
                },
                { text: rf.description, fontSize: 9, color: '#374151', margin: [0, 6, 0, 6] },
                {
                  text: 'Recommended Actions:',
                  fontSize: 8,
                  bold: true,
                  color: '#6B7280',
                  margin: [0, 4, 0, 2]
                },
                {
                  ul: rf.recommendedActions.map(a => ({ text: a, fontSize: 8 })),
                  margin: [0, 0, 0, 4]
                }
              ],
              margin: [8, 8, 8, 8]
            }
          ]]
        },
        layout: {
          hLineWidth: () => 1,
          vLineWidth: () => 1,
          hLineColor: () => '#E5E7EB',
          vLineColor: () => '#E5E7EB',
        },
        margin: [0, 0, 0, 8]
      });
    });
  }

  // Header with logo and title
  const headerContent: any = logoDataUrl
    ? {
        columns: [
          { image: 'logo', width: 28, margin: [0, 0, 12, 0] },
          {
            stack: [
              { text: 'CompliLedger', fontSize: 14, bold: true, color: '#FFFFFF' },
              { text: 'SEC Regulatory Compliance Report', fontSize: 10, color: '#9CA3AF', margin: [0, 2, 0, 0] }
            ]
          }
        ],
        columnGap: 8
      }
    : {
        stack: [
          { text: 'CompliLedger', fontSize: 14, bold: true, color: '#FFFFFF' },
          { text: 'SEC Regulatory Compliance Report', fontSize: 10, color: '#9CA3AF', margin: [0, 2, 0, 0] }
        ]
      };

  // Document definition
  const docDefinition: any = {
    pageSize: 'A4',
    pageMargins: [40, 60, 40, 60],

    header: {
      table: {
        widths: ['*'],
        body: [[headerContent]]
      },
      layout: {
        hLineWidth: () => 0,
        vLineWidth: () => 0,
        paddingLeft: () => 40,
        paddingRight: () => 40,
        paddingTop: () => 16,
        paddingBottom: () => 16,
      },
      fillColor: '#0F172A',
      margin: [0, 0, 0, 0]
    },

    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          columns: [
            ...(logoDataUrl ? [{ image: 'logo', width: 14, margin: [0, 0, 6, 0] }] : []),
            { text: 'CompliLedger', fontSize: 8, color: '#6B7280' },
            { text: ' • Regulatory Compliance Platform', fontSize: 8, color: '#9CA3AF' }
          ],
          columnGap: 2,
          width: 'auto'
        },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          alignment: 'right',
          fontSize: 8,
          color: '#6B7280'
        }
      ],
      margin: [40, 20, 40, 0]
    }),

    content: [
      // Report metadata section
      {
        table: {
          widths: ['auto', '*', 'auto', '*'],
          body: [
            [
              { text: 'Report ID:', style: 'metaLabel' },
              { text: report.reportId, style: 'metaValue' },
              { text: 'Generated:', style: 'metaLabel' },
              { text: new Date(report.generatedAt).toLocaleString(), style: 'metaValue' },
            ],
            [
              { text: 'Regulation:', style: 'metaLabel' },
              { text: report.regulation.displayName, style: 'metaValue', colSpan: 3 },
              {}, {}
            ],
            [
              { text: 'Artifact Hash:', style: 'metaLabel' },
              { text: artifactHash, style: 'metaValueMono', colSpan: 3 },
              {}, {}
            ],
            ...(artifactFilename ? [[
              { text: 'Artifact:', style: 'metaLabel' },
              { text: artifactFilename, style: 'metaValue', colSpan: 3 },
              {}, {}
            ]] : []),
          ]
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 20]
      },

      // Score panel
      {
        table: {
          widths: ['*', '*', '*', '*'],
          body: [
            [
              { text: 'Overall Score', style: 'panelLabel' },
              { text: 'Status', style: 'panelLabel' },
              { text: 'Grade', style: 'panelLabel' },
              { text: 'Risk Level', style: 'panelLabel' },
            ],
            [
              {
                text: `${report.overall.score}%`,
                style: 'panelValue',
                color: getScoreColor(report.overall.score)
              },
              {
                text: report.overall.status,
                style: 'panelValue',
                color: getStatusColor(report.overall.status)
              },
              { text: report.overall.grade, style: 'panelValue' },
              { text: report.overall.riskLevel, style: 'panelValue' },
            ]
          ]
        },
        layout: {
          hLineWidth: (i: number) => i === 1 ? 1 : 0,
          vLineWidth: () => 0,
          hLineColor: () => '#E5E7EB',
          paddingTop: () => 8,
          paddingBottom: () => 8,
        },
        margin: [0, 0, 0, 8]
      },

      // Breakdown stats
      {
        table: {
          widths: ['*', '*', '*', '*'],
          body: [[
            {
              stack: [
                { text: `${report.breakdown.total}`, fontSize: 18, bold: true, color: '#3B82F6', alignment: 'center' },
                { text: 'Total Controls', fontSize: 8, color: '#6B7280', alignment: 'center', margin: [0, 4, 0, 0] }
              ],
              margin: [0, 8, 0, 8]
            },
            {
              stack: [
                { text: `${report.breakdown.pass}`, fontSize: 18, bold: true, color: '#10B981', alignment: 'center' },
                { text: 'Passed', fontSize: 8, color: '#6B7280', alignment: 'center', margin: [0, 4, 0, 0] }
              ],
              margin: [0, 8, 0, 8]
            },
            {
              stack: [
                { text: `${report.breakdown.fail}`, fontSize: 18, bold: true, color: '#EF4444', alignment: 'center' },
                { text: 'Failed', fontSize: 8, color: '#6B7280', alignment: 'center', margin: [0, 4, 0, 0] }
              ],
              margin: [0, 8, 0, 8]
            },
            {
              stack: [
                { text: `${report.breakdown.manual}`, fontSize: 18, bold: true, color: '#F59E0B', alignment: 'center' },
                { text: 'Manual Review', fontSize: 8, color: '#6B7280', alignment: 'center', margin: [0, 4, 0, 0] }
              ],
              margin: [0, 8, 0, 8]
            },
          ]]
        },
        layout: {
          hLineWidth: () => 1,
          vLineWidth: () => 1,
          hLineColor: () => '#E5E7EB',
          vLineColor: () => '#E5E7EB',
        },
        margin: [0, 0, 0, 20]
      },

      // Summary
      { text: 'Executive Summary', style: 'sectionHeader', margin: [0, 0, 0, 8] },
      {
        text: report.overall.summary,
        fontSize: 10,
        color: '#374151',
        lineHeight: 1.4,
        margin: [0, 0, 0, 20]
      },

      // Controls section
      { text: 'Control Assessments', style: 'sectionHeader', margin: [0, 0, 0, 10] },
      {
        table: {
          headerRows: 1,
          widths: ['*', 60, 70, 50],
          body: controlsTableBody
        },
        layout: {
          hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5,
          vLineWidth: () => 0,
          hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB',
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 20]
      },

      // Findings section
      ...(report.findings.length > 0 ? [
        { text: `Findings (${report.findings.length})`, style: 'sectionHeader', margin: [0, 0, 0, 10] },
        {
          table: {
            headerRows: 1,
            widths: ['*', 70, 60, '*'],
            body: findingsTableBody
          },
          layout: {
            hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5,
            vLineWidth: () => 0,
            hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB',
            paddingTop: () => 4,
            paddingBottom: () => 4,
          },
          margin: [0, 0, 0, 20]
        }
      ] : []),

      // Red flags section
      ...redFlagsContent,

      // Recommendations section
      ...(report.recommendations && report.recommendations.length > 0 ? [
        { text: 'Recommendations', style: 'sectionHeader', margin: [0, 20, 0, 10] },
        ...report.recommendations.map((rec, index) => ({
          table: {
            widths: ['auto', '*'],
            body: [[
              {
                text: `${index + 1}`,
                fontSize: 10,
                bold: true,
                color: '#FFFFFF',
                fillColor: '#3B82F6',
                alignment: 'center',
                margin: [8, 6, 8, 6]
              },
              {
                stack: [
                  { text: rec.title, bold: true, fontSize: 10 },
                  { text: rec.description, fontSize: 9, color: '#4B5563', margin: [0, 4, 0, 4] },
                  {
                    columns: [
                      { text: `Priority: ${rec.priority}`, fontSize: 8, color: '#6B7280' },
                      { text: `Effort: ${rec.effort}`, fontSize: 8, color: '#6B7280' },
                    ]
                  }
                ],
                margin: [8, 6, 8, 6]
              }
            ]]
          },
          layout: {
            hLineWidth: () => 1,
            vLineWidth: () => 1,
            hLineColor: () => '#E5E7EB',
            vLineColor: () => '#E5E7EB',
          },
          margin: [0, 0, 0, 8]
        }))
      ] : []),

      // Disclaimer
      {
        text: 'This report is generated automatically by CompliLedger\'s compliance assessment engine. It should be reviewed by qualified personnel before making compliance decisions.',
        fontSize: 8,
        color: '#9CA3AF',
        italics: true,
        margin: [0, 30, 0, 0]
      }
    ],

    styles: {
      sectionHeader: {
        fontSize: 14,
        bold: true,
        color: '#111827',
      },
      tableHeader: {
        bold: true,
        fontSize: 9,
        color: '#111827',
        fillColor: '#F3F4F6',
        margin: [4, 8, 4, 8]
      },
      metaLabel: {
        fontSize: 9,
        bold: true,
        color: '#6B7280',
        margin: [0, 4, 8, 4]
      },
      metaValue: {
        fontSize: 9,
        color: '#111827',
        margin: [0, 4, 0, 4]
      },
      metaValueMono: {
        fontSize: 8,
        color: '#111827',
        margin: [0, 4, 0, 4]
      },
      panelLabel: {
        fontSize: 9,
        color: '#6B7280',
        alignment: 'center',
        margin: [0, 4, 0, 4]
      },
      panelValue: {
        fontSize: 16,
        bold: true,
        alignment: 'center',
        margin: [0, 4, 0, 8]
      }
    },

    defaultStyle: {
      font: 'Roboto'
    },

    images: logoDataUrl ? { logo: logoDataUrl } : {}
  };

  // Generate PDF
  const maker = typeof window !== 'undefined' && (window as any).pdfMake
    ? (window as any).pdfMake
    : pdfMake;

  const pdfInstance = maker.createPdf(docDefinition);
  const filename = `CompliLedger_Report_${artifactHash.slice(0, 12)}.pdf`;

  if (mode === 'open') {
    pdfInstance.getBlob((blob: Blob) => {
      if (!blob) throw new Error('Failed to generate PDF blob');
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        // Fallback to download if popup blocked
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  } else {
    pdfInstance.getBlob((blob: Blob) => {
      if (!blob) throw new Error('Failed to generate PDF blob');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }
}
