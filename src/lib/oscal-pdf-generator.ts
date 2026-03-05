interface OscalPdfOptions {
  title: string;
  artifactLabel: string;
  artifactId?: string;
  systemName?: string;
  oscalJson: Record<string, unknown>;
}

let cachedLogoDataUrl: string | null = null;
async function loadLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;

  try {
    const response = await fetch('/Logo.png', { mode: 'cors' });
    if (!response.ok) return null;

    const blob = await response.blob();
    return await new Promise((resolve) => {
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

function safeString(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function extractRoot(oscalJson: Record<string, unknown>): { rootKey: string; root: any } {
  const keys = Object.keys(oscalJson || {});
  const rootKey = keys.length > 0 ? keys[0] : 'oscal';
  const root = (oscalJson as any)?.[rootKey] ?? oscalJson;
  return { rootKey, root };
}

function buildMetaRows(root: any): Array<[string, string]> {
  const md = root?.metadata;
  const props = Array.isArray(root?.props) ? root.props : [];
  const propMap = new Map<string, string>();
  props.forEach((p: any) => {
    const k = safeString(p?.name);
    const v = safeString(p?.value);
    if (k && k !== '—') propMap.set(k, v);
  });

  return [
    ['OSCAL Version', safeString(md?.['oscal-version'] ?? md?.oscalVersion ?? md?.oscal_version)],
    ['Document Version', safeString(md?.version)],
    ['Last Modified', safeString(md?.['last-modified'] ?? md?.lastModified ?? md?.last_modified)],
    ['Snapshot ID', propMap.get('controlhub-snapshot-id') || '—'],
    ['Snapshot Hash', propMap.get('controlhub-snapshot-hash') || '—'],
  ];
}

function countForKey(root: any, key: string): number {
  const v = root?.[key];
  if (Array.isArray(v)) return v.length;
  return 0;
}

function propValue(props: any[], name: string): string {
  const p = (Array.isArray(props) ? props : []).find((x: any) => String(x?.name || '') === name);
  return safeString(p?.value);
}

function firstRootKey(oscalJson: Record<string, unknown>): string {
  const keys = Object.keys(oscalJson || {});
  return keys.length ? keys[0] : 'oscal';
}

export async function generateOscalArtifactPDF(
  options: OscalPdfOptions,
  mode: 'download' | 'open' = 'download'
): Promise<void> {
  let pdfMake: any;
  try {
    const pdfMakeMod = await import('pdfmake/build/pdfmake.js');
    pdfMake = pdfMakeMod?.default || pdfMakeMod;

    if (typeof window !== 'undefined') {
      (window as any).pdfMake = pdfMake;
    }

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

  const logoDataUrl = await loadLogoDataUrl();
  const { rootKey, root } = extractRoot(options.oscalJson);

  const rootKeyActual = firstRootKey(options.oscalJson);

  const metadataTitle = safeString(root?.metadata?.title);
  const metaRows = buildMetaRows(root);

  const highlights: Array<{ label: string; value: string }> = [
    { label: 'Document Type', value: options.artifactLabel },
    { label: 'Root Key', value: rootKey },
    { label: 'Document Title', value: metadataTitle },
    ...(options.systemName ? [{ label: 'System', value: options.systemName }] : []),
    ...(options.artifactId ? [{ label: 'Artifact ID', value: options.artifactId }] : []),
  ];

  const counts = [
    { label: 'Components', value: String(countForKey(root, 'components') || countForKey(root?.['system-security-plan'], 'system-implementation') || 0) },
    { label: 'Props', value: String(Array.isArray(root?.props) ? root.props.length : 0) },
    { label: 'PoA&M Items', value: String(countForKey(root, 'poam-items')) },
    { label: 'Findings', value: String(countForKey(root, 'results') || countForKey(root, 'findings') || 0) },
  ];

  const formattedSections: any[] = [];

  if (rootKeyActual === 'assessment-results') {
    const results = Array.isArray(root?.results) ? root.results : [];
    const first = results[0];
    const props = Array.isArray(first?.props) ? first.props : [];
    const findings = Array.isArray(first?.findings) ? first.findings : [];
    const observations = Array.isArray(first?.observations) ? first.observations : [];

    formattedSections.push({
      text: 'Assessment Summary',
      style: 'sectionHeader',
      margin: [0, 12, 0, 8],
    });

    formattedSections.push({
      table: {
        widths: ['*', '*', '*', '*'],
        body: [[
          { stack: [{ text: propValue(props, 'total-controls') || '—', fontSize: 16, bold: true, alignment: 'center' }, { text: 'Total Controls', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: propValue(props, 'passed-controls') || '—', fontSize: 16, bold: true, alignment: 'center', color: '#16A34A' }, { text: 'Passed', fontSize: 8, alignment: 'center', color: '#16A34A' }], fillColor: '#DCFCE7', margin: [0, 8, 0, 8] },
          { stack: [{ text: propValue(props, 'findings-count') || String(findings.length), fontSize: 16, bold: true, alignment: 'center', color: '#DC2626' }, { text: 'Findings', fontSize: 8, alignment: 'center', color: '#DC2626' }], fillColor: '#FEE2E2', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(observations.length), fontSize: 16, bold: true, alignment: 'center', color: '#D97706' }, { text: 'Observations', fontSize: 8, alignment: 'center', color: '#D97706' }], fillColor: '#FEF3C7', margin: [0, 8, 0, 8] },
        ]],
      },
      layout: { hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => '#E5E7EB', vLineColor: () => '#E5E7EB' },
      margin: [0, 0, 0, 12],
    });

    formattedSections.push({
      table: {
        widths: ['auto', '*', 'auto', '*'],
        body: [
          [{ text: 'Result UUID:', style: 'metaLabel' }, { text: safeString(first?.uuid || ''), style: 'metaValueMono' }, { text: 'Assessment Start:', style: 'metaLabel' }, { text: safeString(first?.start || ''), style: 'metaValue' }],
        ],
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 12],
    });

    formattedSections.push({ text: 'Findings', style: 'sectionHeader', margin: [0, 8, 0, 8] });

    const findingsTable: any[][] = [[
      { text: 'Control', style: 'tableHeader' },
      { text: 'Severity', style: 'tableHeader' },
      { text: 'Status', style: 'tableHeader' },
      { text: 'State', style: 'tableHeader' },
      { text: 'Title', style: 'tableHeader' },
      { text: 'Description', style: 'tableHeader' },
    ]];

    findings.forEach((f: any) => {
      const fProps = Array.isArray(f?.props) ? f.props : [];
      findingsTable.push([
        { text: safeString(f?.target?.['target-id'] || ''), fontSize: 8, bold: true },
        { text: propValue(fProps, 'severity'), fontSize: 8 },
        { text: propValue(fProps, 'status'), fontSize: 8 },
        { text: safeString(f?.target?.status?.state || ''), fontSize: 8 },
        { text: safeString(f?.title || ''), fontSize: 8 },
        { text: safeString(f?.description || ''), fontSize: 7, color: '#6B7280' },
      ]);
    });

    formattedSections.push({
      table: { headerRows: 1, widths: [45, 45, 40, 55, '*', '*'], body: findingsTable },
      layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
      margin: [0, 0, 0, 0],
    });

    if (observations.length > 0) {
      formattedSections.push({ text: 'Observations', style: 'sectionHeader', margin: [0, 16, 0, 8] });

      const obsTable: any[][] = [[
        { text: 'Title', style: 'tableHeader' },
        { text: 'Methods', style: 'tableHeader' },
        { text: 'Collected', style: 'tableHeader' },
        { text: 'Description', style: 'tableHeader' },
      ]];

      observations.forEach((o: any) => {
        const methods = Array.isArray(o?.methods) ? o.methods.join(', ') : '';
        obsTable.push([
          { text: safeString(o?.title || ''), fontSize: 8, bold: true },
          { text: methods, fontSize: 8 },
          { text: safeString(o?.collected || ''), fontSize: 8 },
          { text: safeString(o?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });

      formattedSections.push({
        table: { headerRows: 1, widths: ['*', 60, 80, '*'], body: obsTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }
  } else if (rootKeyActual === 'plan-of-action-and-milestones') {
    const items = Array.isArray(root?.['poam-items']) ? root['poam-items'] : [];

    formattedSections.push({
      text: 'POA&M Items',
      style: 'sectionHeader',
      margin: [0, 12, 0, 8],
    });

    const tableBody: any[][] = [[
      { text: 'Control', style: 'tableHeader' },
      { text: 'Severity', style: 'tableHeader' },
      { text: 'Status', style: 'tableHeader' },
      { text: 'Milestone Date', style: 'tableHeader' },
      { text: 'Milestone', style: 'tableHeader' },
      { text: 'Title', style: 'tableHeader' },
      { text: 'Description', style: 'tableHeader' },
      { text: 'Related Findings', style: 'tableHeader' },
    ]];

    items.forEach((it: any) => {
      const props = Array.isArray(it?.props) ? it.props : [];
      const propMap = new Map<string, string>();
      props.forEach((p: any) => {
        const k = String(p?.name || '');
        const v = String(p?.value || '');
        if (k) propMap.set(k, v);
      });

      const milestones = Array.isArray(it?.milestones) ? it.milestones : [];
      const relatedFindings = Array.isArray(it?.['related-findings']) ? it['related-findings'] : [];
      const relatedFindingUuids = relatedFindings.map((rf: any) => String(rf?.['finding-uuid'] || '')).filter(Boolean);

      if (milestones.length === 0) {
        tableBody.push([
          { text: safeString(propMap.get('control-id') || ''), fontSize: 8, bold: true },
          { text: safeString(propMap.get('severity') || ''), fontSize: 8 },
          { text: safeString(propMap.get('status') || ''), fontSize: 8 },
          { text: '—', fontSize: 8 },
          { text: '—', fontSize: 8 },
          { text: safeString(it?.title || ''), fontSize: 8, bold: true },
          { text: safeString(it?.description || ''), fontSize: 7, color: '#6B7280' },
          { text: relatedFindingUuids.join('\n'), fontSize: 6, color: '#6B7280' },
        ]);
        return;
      }

      milestones.forEach((m: any, idx: number) => {
        tableBody.push([
          { text: safeString(propMap.get('control-id') || ''), fontSize: 8, bold: true },
          { text: safeString(propMap.get('severity') || ''), fontSize: 8 },
          { text: safeString(propMap.get('status') || ''), fontSize: 8 },
          { text: safeString(m?.schedule?.['task-date'] || m?.schedule?.task_date || ''), fontSize: 8 },
          { text: safeString(m?.title || ''), fontSize: 8 },
          { text: idx === 0 ? safeString(it?.title || '') : '', fontSize: 8, bold: idx === 0 },
          { text: idx === 0 ? safeString(it?.description || '') : '', fontSize: 7, color: '#6B7280' },
          { text: idx === 0 ? relatedFindingUuids.join('\n') : '', fontSize: 6, color: '#6B7280' },
        ]);
      });
    });

    formattedSections.push({
      table: {
        headerRows: 1,
        widths: [40, 40, 40, 55, 75, 90, '*', 90],
        body: tableBody,
      },
      layout: {
        hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5,
        vLineWidth: () => 0,
        hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB',
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
      margin: [0, 0, 0, 0],
    });
  } else if (rootKeyActual === 'component-definition') {
    const components = Array.isArray(root?.components) ? root.components : [];

    formattedSections.push({
      text: 'Components Overview',
      style: 'sectionHeader',
      margin: [0, 12, 0, 8],
    });

    formattedSections.push({
      table: {
        widths: ['*'],
        body: [[{ stack: [{ text: String(components.length), fontSize: 20, bold: true, alignment: 'center' }, { text: 'Total Components', fontSize: 9, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 10, 0, 10] }]],
      },
      layout: { hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => '#E5E7EB', vLineColor: () => '#E5E7EB' },
      margin: [0, 0, 0, 12],
    });

    components.forEach((c: any, idx: number) => {
      const cProps = Array.isArray(c?.props) ? c.props : [];
      const cPropMap = new Map<string, string>();
      cProps.forEach((p: any) => { if (p?.name) cPropMap.set(String(p.name), String(p?.value || '')); });

      const ctrlImpls = Array.isArray(c?.['control-implementations']) ? c['control-implementations'] : [];
      const implReqs: Array<{ controlId: string; desc: string }> = [];
      ctrlImpls.forEach((ci: any) => {
        const reqs = Array.isArray(ci?.['implemented-requirements']) ? ci['implemented-requirements'] : [];
        reqs.forEach((r: any) => implReqs.push({ controlId: String(r?.['control-id'] || ''), desc: String(r?.description || '') }));
      });

      const respRoles = Array.isArray(c?.['responsible-roles']) ? c['responsible-roles'].map((rr: any) => String(rr?.['role-id'] || '')).filter(Boolean) : [];

      formattedSections.push({
        text: `${idx + 1}. ${safeString(c?.title || c?.name || 'Component')}`,
        fontSize: 11,
        bold: true,
        margin: [0, idx > 0 ? 12 : 0, 0, 4],
      });

      formattedSections.push({
        table: {
          widths: ['auto', '*', 'auto', '*'],
          body: [
            [{ text: 'Type:', style: 'metaLabel' }, { text: safeString(c?.type || ''), style: 'metaValue' }, { text: 'Version:', style: 'metaLabel' }, { text: cPropMap.get('version') || '—', style: 'metaValue' }],
          ],
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 4],
      });

      if (c?.description) {
        formattedSections.push({ text: safeString(c.description), fontSize: 8, color: '#4B5563', margin: [0, 0, 0, 4] });
      }

      if (respRoles.length > 0) {
        formattedSections.push({ text: `Responsible Roles: ${respRoles.join(', ')}`, fontSize: 8, color: '#6B7280', margin: [0, 0, 0, 4] });
      }

      if (implReqs.length > 0) {
        formattedSections.push({ text: `Control Implementations (${implReqs.length})`, fontSize: 9, bold: true, margin: [0, 4, 0, 4] });

        const ctrlTable: any[][] = [[{ text: 'Control ID', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
        implReqs.forEach((ir) => {
          ctrlTable.push([{ text: ir.controlId, fontSize: 8, bold: true }, { text: ir.desc, fontSize: 7, color: '#6B7280' }]);
        });

        formattedSections.push({
          table: { headerRows: 1, widths: [60, '*'], body: ctrlTable },
          layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 2, paddingBottom: () => 2 },
          margin: [0, 0, 0, 0],
        });
      }
    });
  } else if (rootKeyActual === 'system-security-plan') {
    const sys = root?.['system-characteristics'] || root?.system_characteristics;
    const impl = root?.['system-implementation'] || root?.system_implementation;
    const ctrlImpl = root?.['control-implementation'] || root?.control_implementation;
    const importProfile = root?.['import-profile'] || root?.import_profile;

    const components = Array.isArray(impl?.components) ? impl.components : [];
    const users = Array.isArray(impl?.users) ? impl.users : [];
    const implReqs = Array.isArray(ctrlImpl?.['implemented-requirements']) ? ctrlImpl['implemented-requirements'] : [];

    const sysInfo = sys?.['system-information'] || sys?.system_information;
    const infoTypes = Array.isArray(sysInfo?.['information-types']) ? sysInfo['information-types'] : [];
    const authBoundary = sys?.['authorization-boundary'] || sys?.authorization_boundary;
    const securityLevel = sys?.['security-sensitivity-level'] || sys?.security_sensitivity_level || '';

    formattedSections.push({
      text: 'System Characteristics',
      style: 'sectionHeader',
      margin: [0, 12, 0, 8],
    });

    formattedSections.push({
      table: {
        widths: ['auto', '*', 'auto', '*'],
        body: [
          [{ text: 'System Name:', style: 'metaLabel' }, { text: safeString(sys?.['system-name'] || sys?.system_name || sys?.title || ''), style: 'metaValue' }, { text: 'Security Level:', style: 'metaLabel' }, { text: safeString(securityLevel), style: 'metaValue' }],
        ],
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 8],
    });

    if (sys?.description) {
      formattedSections.push({ text: 'System Description', fontSize: 10, bold: true, margin: [0, 4, 0, 4] });
      formattedSections.push({ text: safeString(sys.description), fontSize: 8, color: '#4B5563', margin: [0, 0, 0, 8] });
    }

    if (authBoundary?.description) {
      formattedSections.push({ text: 'Authorization Boundary', fontSize: 10, bold: true, margin: [0, 4, 0, 4] });
      formattedSections.push({ text: safeString(authBoundary.description), fontSize: 8, color: '#4B5563', margin: [0, 0, 0, 8] });
    }

    if (importProfile?.href) {
      formattedSections.push({ text: `Import Profile: ${safeString(importProfile.href)}`, fontSize: 8, color: '#6B7280', margin: [0, 0, 0, 8] });
    }

    formattedSections.push({
      table: {
        widths: ['*', '*', '*', '*'],
        body: [[
          { stack: [{ text: String(components.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Components', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(users.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Users', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(implReqs.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Controls Implemented', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(infoTypes.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Information Types', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
        ]],
      },
      layout: { hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => '#E5E7EB', vLineColor: () => '#E5E7EB' },
      margin: [0, 0, 0, 12],
    });

    if (infoTypes.length > 0) {
      formattedSections.push({ text: 'Information Types', style: 'sectionHeader', margin: [0, 8, 0, 8] });
      const infoTable: any[][] = [[{ text: 'Title', style: 'tableHeader' }, { text: 'C', style: 'tableHeader' }, { text: 'I', style: 'tableHeader' }, { text: 'A', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      infoTypes.forEach((it: any) => {
        infoTable.push([
          { text: safeString(it?.title || ''), fontSize: 8, bold: true },
          { text: safeString(it?.['confidentiality-impact']?.base || ''), fontSize: 8 },
          { text: safeString(it?.['integrity-impact']?.base || ''), fontSize: 8 },
          { text: safeString(it?.['availability-impact']?.base || ''), fontSize: 8 },
          { text: safeString(it?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: ['*', 30, 30, 30, '*'], body: infoTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }

    if (components.length > 0) {
      formattedSections.push({ text: 'System Components', style: 'sectionHeader', margin: [0, 12, 0, 8] });
      const compTable: any[][] = [[{ text: 'Title', style: 'tableHeader' }, { text: 'Type', style: 'tableHeader' }, { text: 'Status', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      components.forEach((c: any) => {
        compTable.push([
          { text: safeString(c?.title || c?.name || ''), fontSize: 8, bold: true },
          { text: safeString(c?.type || ''), fontSize: 8 },
          { text: safeString(c?.status?.state || ''), fontSize: 8 },
          { text: safeString(c?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: ['*', 60, 50, '*'], body: compTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }

    if (users.length > 0) {
      formattedSections.push({ text: 'System Users', style: 'sectionHeader', margin: [0, 12, 0, 8] });
      const userTable: any[][] = [[{ text: 'Title', style: 'tableHeader' }, { text: 'Roles', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      users.forEach((u: any) => {
        const roleIds = Array.isArray(u?.['role-ids']) ? u['role-ids'].join(', ') : '';
        userTable.push([
          { text: safeString(u?.title || u?.name || ''), fontSize: 8, bold: true },
          { text: roleIds, fontSize: 8 },
          { text: safeString(u?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: ['*', 80, '*'], body: userTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }

    if (implReqs.length > 0) {
      formattedSections.push({ text: 'Control Implementations', style: 'sectionHeader', margin: [0, 12, 0, 8] });
      const ctrlTable: any[][] = [[{ text: 'Control ID', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      implReqs.forEach((r: any) => {
        ctrlTable.push([
          { text: safeString(r?.['control-id'] || ''), fontSize: 8, bold: true },
          { text: safeString(r?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: [60, '*'], body: ctrlTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }
  } else if (rootKeyActual === 'assessment-plan') {
    const tasks = Array.isArray(root?.tasks) ? root.tasks : [];
    const subjects = Array.isArray(root?.['assessment-subjects']) ? root['assessment-subjects'] : [];
    const importSsp = root?.['import-ssp'] || root?.import_ssp;
    const localDefs = root?.['local-definitions'] || root?.local_definitions;
    const activities = Array.isArray(localDefs?.activities) ? localDefs.activities : [];
    const objectives = Array.isArray(localDefs?.objectives) ? localDefs.objectives : [];

    formattedSections.push({
      text: 'Assessment Plan Overview',
      style: 'sectionHeader',
      margin: [0, 12, 0, 8],
    });

    if (importSsp?.href) {
      formattedSections.push({ text: `Import SSP Reference: ${safeString(importSsp.href)}`, fontSize: 8, color: '#6B7280', margin: [0, 0, 0, 8] });
    }

    formattedSections.push({
      table: {
        widths: ['*', '*', '*', '*'],
        body: [[
          { stack: [{ text: String(subjects.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Assessment Subjects', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(tasks.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Tasks', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(activities.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Activities', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
          { stack: [{ text: String(objectives.length), fontSize: 16, bold: true, alignment: 'center' }, { text: 'Objectives', fontSize: 8, alignment: 'center', color: '#6B7280' }], fillColor: '#F3F4F6', margin: [0, 8, 0, 8] },
        ]],
      },
      layout: { hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => '#E5E7EB', vLineColor: () => '#E5E7EB' },
      margin: [0, 0, 0, 12],
    });

    if (subjects.length > 0) {
      formattedSections.push({ text: 'Assessment Subjects', style: 'sectionHeader', margin: [0, 8, 0, 8] });
      const subjTable: any[][] = [[{ text: 'Type', style: 'tableHeader' }, { text: 'Include All', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      subjects.forEach((s: any) => {
        const includeAll = s?.['include-all'] ? 'Yes' : 'No';
        subjTable.push([
          { text: safeString(s?.type || ''), fontSize: 8, bold: true },
          { text: includeAll, fontSize: 8 },
          { text: safeString(s?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: [80, 60, '*'], body: subjTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }

    if (tasks.length > 0) {
      formattedSections.push({ text: 'Assessment Tasks', style: 'sectionHeader', margin: [0, 12, 0, 8] });
      const taskTable: any[][] = [[{ text: 'Title', style: 'tableHeader' }, { text: 'Type', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      tasks.forEach((t: any) => {
        const tProps = Array.isArray(t?.props) ? t.props : [];
        const taskType = tProps.find((p: any) => p?.name === 'type')?.value || t?.type || '';
        taskTable.push([
          { text: safeString(t?.title || ''), fontSize: 8, bold: true },
          { text: safeString(taskType), fontSize: 8 },
          { text: safeString(t?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: ['*', 70, '*'], body: taskTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }

    if (activities.length > 0) {
      formattedSections.push({ text: 'Assessment Activities', style: 'sectionHeader', margin: [0, 12, 0, 8] });
      const actTable: any[][] = [[{ text: 'Title', style: 'tableHeader' }, { text: 'Steps', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }]];
      activities.forEach((a: any) => {
        const steps = Array.isArray(a?.steps) ? a.steps : [];
        actTable.push([
          { text: safeString(a?.title || ''), fontSize: 8, bold: true },
          { text: String(steps.length), fontSize: 8 },
          { text: safeString(a?.description || ''), fontSize: 7, color: '#6B7280' },
        ]);
      });
      formattedSections.push({
        table: { headerRows: 1, widths: ['*', 40, '*'], body: actTable },
        layout: { hLineWidth: (i: number, node: any) => i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5, vLineWidth: () => 0, hLineColor: (i: number) => i === 1 ? '#1F2937' : '#E5E7EB', paddingTop: () => 3, paddingBottom: () => 3 },
        margin: [0, 0, 0, 0],
      });
    }
  }

  const headerContent: any = logoDataUrl
    ? {
        columns: [
          { image: 'logo', width: 28, margin: [0, 0, 12, 0] },
          {
            stack: [
              { text: 'CompliLedger', fontSize: 14, bold: true, color: '#FFFFFF' },
              { text: options.title, fontSize: 10, color: '#9CA3AF', margin: [0, 2, 0, 0] },
            ],
          },
        ],
        columnGap: 8,
      }
    : {
        stack: [
          { text: 'CompliLedger', fontSize: 14, bold: true, color: '#FFFFFF' },
          { text: options.title, fontSize: 10, color: '#9CA3AF', margin: [0, 2, 0, 0] },
        ],
      };

  const docDefinition: any = {
    pageSize: 'A4',
    pageMargins: [40, 60, 40, 60],

    header: {
      table: {
        widths: ['*'],
        body: [[headerContent]],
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
      margin: [0, 0, 0, 0],
    },

    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          columns: [
            ...(logoDataUrl ? [{ image: 'logo', width: 14, margin: [0, 0, 6, 0] }] : []),
            { text: 'CompliLedger', fontSize: 8, color: '#6B7280' },
            { text: ' • Compliance Engine / OSCAL', fontSize: 8, color: '#9CA3AF' },
          ],
          columnGap: 2,
          width: 'auto',
        },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          alignment: 'right',
          fontSize: 8,
          color: '#6B7280',
        },
      ],
      margin: [40, 20, 40, 0],
    }),

    content: [
      { text: options.artifactLabel, style: 'sectionHeader', margin: [0, 0, 0, 8] },
      {
        table: {
          widths: ['auto', '*', 'auto', '*'],
          body: highlights.reduce((rows: any[][], it, idx) => {
            if (idx % 2 === 0) {
              const next = highlights[idx + 1];
              rows.push([
                { text: `${it.label}:`, style: 'metaLabel' },
                { text: it.value, style: 'metaValue' },
                { text: `${next?.label || ''}${next ? ':' : ''}`, style: 'metaLabel' },
                { text: next?.value || '', style: 'metaValue' },
              ]);
            }
            return rows;
          }, []),
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 12],
      },
      {
        table: {
          widths: ['auto', '*'],
          body: metaRows.map(([k, v]) => ([
            { text: `${k}:`, style: 'metaLabel' },
            { text: v, style: k.toLowerCase().includes('hash') ? 'metaValueMono' : 'metaValue' },
          ])),
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 12],
      },
      {
        table: {
          widths: ['*', '*', '*', '*'],
          body: [[
            ...counts.map((c) => ({
              stack: [
                { text: c.value, fontSize: 16, bold: true, alignment: 'center', color: '#111827' },
                { text: c.label, fontSize: 8, alignment: 'center', color: '#6B7280', margin: [0, 4, 0, 0] },
              ],
              margin: [0, 8, 0, 8],
            })),
          ]],
        },
        layout: {
          hLineWidth: () => 1,
          vLineWidth: () => 1,
          hLineColor: () => '#E5E7EB',
          vLineColor: () => '#E5E7EB',
        },
        margin: [0, 0, 0, 16],
      },
      ...formattedSections,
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
        margin: [0, 4, 8, 4],
      },
      metaValue: {
        fontSize: 9,
        color: '#111827',
        margin: [0, 4, 0, 4],
      },
      metaValueMono: {
        fontSize: 8,
        color: '#111827',
        margin: [0, 4, 0, 4],
      },
    },

    defaultStyle: {
      font: 'Roboto',
    },

    images: logoDataUrl ? { logo: logoDataUrl } : {},
  };

  const maker = typeof window !== 'undefined' && (window as any).pdfMake
    ? (window as any).pdfMake
    : pdfMake;

  const pdfInstance = maker.createPdf(docDefinition);
  const filename = `${options.artifactLabel.replace(/[^a-z0-9_-]+/gi, '_')}${options.artifactId ? `_${options.artifactId.slice(0, 8)}` : ''}.pdf`;

  if (mode === 'open') {
    pdfInstance.getBlob((blob: Blob) => {
      if (!blob) throw new Error('Failed to generate PDF blob');
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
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
