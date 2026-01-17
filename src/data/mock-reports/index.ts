import reportStrongPass92 from './report-strong-pass-92.json';
import reportGood85 from './report-good-85.json';
import reportPartial78 from './report-partial-78.json';
import reportPartial65 from './report-partial-65.json';
import reportFail48 from './report-fail-48.json';

export interface MockReport {
  reportType: string;
  reportVersion: string;
  reportId: string;
  classification: string;
  generatedAt: string;
  overall: {
    status: 'PASS' | 'PARTIAL' | 'FAIL';
    score: number;
    grade: string;
    summary: string;
    riskLevel: string;
    compliancePercentage: number;
    deploymentRecommendation?: string;
  };
  regulation: {
    code: string;
    displayName: string;
    version: string;
    effectiveDate: string;
    description: string;
  };
  breakdown: {
    total: number;
    pass: number;
    fail: number;
    manual: number;
    notApplicable: number;
  };
  controls: Array<{
    controlId: string;
    title: string;
    domain: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    automation: 'AUTOMATED' | 'MANUAL';
    status: 'PASS' | 'FAIL' | 'MANUAL' | 'NOT_APPLICABLE';
    score: number;
    rationale: string;
    evidenceRefs: string[];
    technicalDetails?: Record<string, any>;
    failureDetails?: Record<string, any>;
    manualVerification?: {
      required: boolean;
      checklistItems: string[];
    };
  }>;
  findings: Array<{
    findingId: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    title: string;
    regulationCode: string;
    mappedControlId: string;
    status: string;
    summary: string;
    description?: string;
    impact?: string;
    likelihood?: string;
    affectedComponents?: string[];
    recommendation: {
      shortFix: string;
      priority?: string;
      effort?: string;
      steps: string[];
    };
    evidenceRefs: string[];
    remediationDeadline?: string;
    assignedTo?: string;
    complianceMapping?: Record<string, string>;
    businessImpact?: Record<string, string>;
    cveDetails?: Array<Record<string, any>>;
  }>;
  evidence: Array<{
    evidenceId: string;
    type: string;
    title: string;
    description?: string;
    artifactHash: string;
    createdAt: string;
    details?: Record<string, any>;
    codeReference?: Record<string, string>;
  }>;
  redFlags: Array<{
    redFlagId: string;
    type: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    status: 'OPEN' | 'MITIGATED' | 'CLOSED';
    detectedAt: string;
    description: string;
    mappedControls: string[];
    recommendedActions: string[];
    riskScore?: number;
    exploitability?: string;
    businessImpact?: string;
  }>;
  recommendations: Array<{
    id: string;
    priority: string;
    title: string;
    description: string;
    effort: string;
    category: string;
    deadline?: string;
    steps: string[];
  }>;
  remediationPlan?: {
    totalItems: number;
    criticalItems: number;
    highItems: number;
    estimatedEffort: string;
    suggestedTimeline: string;
    deploymentStatus?: string;
    phases: Array<{
      phase: number;
      name: string;
      duration: string;
      items: string[];
      priority?: string;
      gateCondition?: string;
    }>;
    milestones?: Array<{
      name: string;
      targetDate: string;
      criteria: string;
    }>;
  };
  metadata: {
    assessmentDuration: string;
    artifactType: string;
    analysisEngine: string;
    checksPerformed: number;
    patternsAnalyzed: number;
    linesOfCode: number;
    riskScore?: number;
    deploymentRecommendation?: string;
  };
}

// Cast imported JSON to MockReport type
const MOCK_REPORTS: MockReport[] = [
  reportStrongPass92 as unknown as MockReport,
  reportGood85 as unknown as MockReport,
  reportPartial78 as unknown as MockReport,
  reportPartial65 as unknown as MockReport,
  reportFail48 as unknown as MockReport,
];

export function getRandomMockReport(): MockReport {
  const index = Math.floor(Math.random() * MOCK_REPORTS.length);
  return MOCK_REPORTS[index];
}

export function getMockReportByScore(targetScore: number): MockReport {
  const scores = [92, 85, 78, 65, 48];
  const closest = scores.reduce((prev, curr) =>
    Math.abs(curr - targetScore) < Math.abs(prev - targetScore) ? curr : prev
  );
  const index = scores.indexOf(closest);
  return MOCK_REPORTS[index];
}

export function populateReportWithArtifactHash(report: MockReport, artifactHash: string): MockReport {
  const populatedReport = JSON.parse(JSON.stringify(report)) as MockReport;

  // Replace all {{ARTIFACT_HASH}} placeholders
  const replaceHash = (obj: any): any => {
    if (typeof obj === 'string') {
      return obj.replace(/\{\{ARTIFACT_HASH\}\}/g, artifactHash);
    }
    if (Array.isArray(obj)) {
      return obj.map(replaceHash);
    }
    if (obj && typeof obj === 'object') {
      const newObj: Record<string, any> = {};
      for (const key in obj) {
        newObj[key] = replaceHash(obj[key]);
      }
      return newObj;
    }
    return obj;
  };

  return replaceHash(populatedReport);
}

export function updateReportTimestamps(report: MockReport): MockReport {
  const now = new Date().toISOString();
  const updatedReport = JSON.parse(JSON.stringify(report)) as MockReport;

  updatedReport.generatedAt = now;

  // Update evidence timestamps
  updatedReport.evidence = updatedReport.evidence.map(ev => ({
    ...ev,
    createdAt: now,
  }));

  // Update red flag timestamps
  updatedReport.redFlags = updatedReport.redFlags.map(rf => ({
    ...rf,
    detectedAt: new Date(Date.now() - Math.random() * 3600000).toISOString(),
  }));

  return updatedReport;
}

// Severity weights for weighted score calculation
const SEVERITY_WEIGHTS: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

/**
 * Calculate weighted overall score from controls based on severity
 */
export function calculateWeightedScore(controls: MockReport['controls']): number {
  let totalWeight = 0;
  let weightedScore = 0;

  controls.forEach(ctrl => {
    const weight = SEVERITY_WEIGHTS[ctrl.severity] || 1;
    totalWeight += weight;
    weightedScore += (ctrl.score / 100) * weight;
  });

  return totalWeight > 0 ? Math.round((weightedScore / totalWeight) * 100) : 0;
}

/**
 * Generate randomized control scores (0, 50, 100) that match the target overall score
 * Uses severity weights to ensure accurate weighted calculation
 */
export function generateWeightedControlScores(
  controls: MockReport['controls'],
  targetScore: number
): MockReport['controls'] {
  const updatedControls = controls.map(ctrl => ({ ...ctrl }));
  const possibleScores = [0, 50, 100];

  // Calculate total weight
  let totalWeight = 0;
  updatedControls.forEach(ctrl => {
    totalWeight += SEVERITY_WEIGHTS[ctrl.severity] || 1;
  });

  // Target weighted sum
  const targetWeightedSum = (targetScore / 100) * totalWeight;

  // Shuffle controls to randomize which ones get which scores
  const shuffledIndices = updatedControls.map((_, i) => i).sort(() => Math.random() - 0.5);

  let currentWeightedSum = 0;

  shuffledIndices.forEach((index, i) => {
    const ctrl = updatedControls[index];
    const weight = SEVERITY_WEIGHTS[ctrl.severity] || 1;
    const isLast = i === shuffledIndices.length - 1;

    if (isLast) {
      // Last control - calculate needed score to hit target
      const neededContribution = targetWeightedSum - currentWeightedSum;
      const neededScore = Math.round((neededContribution / weight) * 100);
      // Clamp to valid scores and pick closest
      ctrl.score = possibleScores.reduce((prev, curr) =>
        Math.abs(curr - neededScore) < Math.abs(prev - neededScore) ? curr : prev
      );
    } else {
      // Assign score based on current status or randomize
      if (ctrl.status === 'PASS') {
        ctrl.score = 100;
      } else if (ctrl.status === 'FAIL') {
        ctrl.score = 0;
      } else {
        // MANUAL or NOT_APPLICABLE - randomize from possible scores
        ctrl.score = possibleScores[Math.floor(Math.random() * possibleScores.length)];
      }
    }

    currentWeightedSum += (ctrl.score / 100) * weight;

    // Update status based on score
    if (ctrl.score === 100) {
      ctrl.status = 'PASS';
    } else if (ctrl.score === 0) {
      ctrl.status = 'FAIL';
    } else {
      ctrl.status = 'MANUAL';
    }
  });

  return updatedControls;
}

/**
 * Update breakdown counts based on control statuses
 */
export function updateBreakdownFromControls(controls: MockReport['controls']): MockReport['breakdown'] {
  return {
    total: controls.length,
    pass: controls.filter(c => c.status === 'PASS').length,
    fail: controls.filter(c => c.status === 'FAIL').length,
    manual: controls.filter(c => c.status === 'MANUAL').length,
    notApplicable: controls.filter(c => c.status === 'NOT_APPLICABLE').length,
  };
}

export { MOCK_REPORTS };
