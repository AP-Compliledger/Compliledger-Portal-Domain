import { System } from './systemsStore';

export interface GatingResult {
  allowed: boolean;
  reason?: string;
  nextAction?: string;
  route?: string;
}

export interface SystemGating {
  canLockCategorization: GatingResult;
  canLockBaseline: GatingResult;
  canStartIngestion: GatingResult;
  canGenerateCD: GatingResult;
  canGenerateSSP: GatingResult;
  canGenerateSAP: GatingResult;
  canRunAssessment: GatingResult;
  canGenerateSAR: GatingResult;
  canGeneratePOAM: GatingResult;
  canAuthorize: GatingResult;
  currentStep: string;
  nextStep: GatingResult;
  overallStatus: string;
}

export function computeGating(system: System): SystemGating {
  const hasUploads = system.sourcesRegistered.uploads.length > 0;
  const categorizationLocked = system.categorization.status === 'locked';
  const baselineLocked = system.baseline.status === 'locked';
  const ingestionCompleted = system.ingestion.status === 'completed';
  const hasCd = !!system.oscalArtifacts.cd?.url;
  const hasSsp = !!system.oscalArtifacts.ssp?.url;
  const hasSap = !!system.oscalArtifacts.sap?.url;
  const hasSar = !!system.oscalArtifacts.sar?.url;
  const hasPoam = !!system.oscalArtifacts.poam?.url;
  const latestAssessment = system.assessmentRuns[system.assessmentRuns.length - 1];
  const assessmentCompleted = latestAssessment?.status === 'completed';
  const hasAuthzDecision = system.authzDecisions.length > 0;

  // Gating rules
  const canLockCategorization: GatingResult = categorizationLocked
    ? { allowed: false, reason: 'Categorization already locked' }
    : { allowed: true, nextAction: 'Lock Categorization', route: `/company/systems/${system.id}/categorization` };

  const canLockBaseline: GatingResult = baselineLocked
    ? { allowed: false, reason: 'Baseline already locked' }
    : system.baseline.level
    ? { allowed: true, nextAction: 'Lock Baseline', route: `/company/systems/${system.id}/baseline` }
    : { allowed: false, reason: 'Select a baseline level first' };

  const canStartIngestion: GatingResult = !hasUploads
    ? { allowed: false, reason: 'Register at least one source first' }
    : ingestionCompleted
    ? { allowed: true, nextAction: 'Re-run Ingestion', route: `/company/systems/${system.id}/ingestion` }
    : { allowed: true, nextAction: 'Start Ingestion', route: `/company/systems/${system.id}/ingestion` };

  const canGenerateCD: GatingResult = !ingestionCompleted
    ? { allowed: false, reason: 'Complete ingestion first' }
    : { allowed: true, nextAction: 'Generate CD', route: `/company/systems/${system.id}/oscal` };

  const canGenerateSSP: GatingResult = !categorizationLocked
    ? { allowed: false, reason: 'Lock categorization first' }
    : !baselineLocked
    ? { allowed: false, reason: 'Lock baseline first' }
    : !hasCd
    ? { allowed: false, reason: 'Generate Component Definition first' }
    : { allowed: true, nextAction: 'Generate SSP', route: `/company/systems/${system.id}/oscal` };

  const canGenerateSAP: GatingResult = !baselineLocked
    ? { allowed: false, reason: 'Lock baseline first' }
    : !hasSsp
    ? { allowed: false, reason: 'Generate SSP first' }
    : { allowed: true, nextAction: 'Generate SAP', route: `/company/systems/${system.id}/oscal` };

  const canRunAssessment: GatingResult = !hasUploads
    ? { allowed: false, reason: 'Register sources first' }
    : { allowed: true, nextAction: 'Run Assessment', route: `/company/systems/${system.id}/assessment` };

  const canGenerateSAR: GatingResult = !assessmentCompleted
    ? { allowed: false, reason: 'Complete an assessment run first' }
    : { allowed: true, nextAction: 'Generate SAR', route: `/company/systems/${system.id}/oscal` };

  const canGeneratePOAM: GatingResult = !hasSar
    ? { allowed: false, reason: 'Generate SAR first' }
    : { allowed: true, nextAction: 'Generate POA&M', route: `/company/systems/${system.id}/oscal` };

  const canAuthorize: GatingResult = !hasSsp
    ? { allowed: false, reason: 'Generate SSP first' }
    : !hasSar
    ? { allowed: false, reason: 'Generate SAR first' }
    : !hasPoam
    ? { allowed: false, reason: 'Generate POA&M first' }
    : { allowed: true, nextAction: 'Capture Authorization', route: `/company/systems/${system.id}/authorize` };

  // Compute overall status (priority order: most advanced first)
  let overallStatus = 'Draft';
  if (hasAuthzDecision) {
    overallStatus = 'Authorized';
  } else if (assessmentCompleted) {
    overallStatus = 'Assessed';
  } else if (ingestionCompleted) {
    overallStatus = 'Ingestion Completed';
  } else if (baselineLocked) {
    overallStatus = 'Ready for Ingestion';
  } else if (categorizationLocked) {
    overallStatus = 'In Progress';
  } else if (hasUploads) {
    overallStatus = 'Sources Registered';
  }

  // Compute current step
  let currentStep = 'Prepare';
  if (hasAuthzDecision) {
    currentStep = 'Monitor';
  } else if (assessmentCompleted) {
    currentStep = 'Authorize';
  } else if (hasSap || hasSsp || hasCd) {
    currentStep = 'Assess';
  } else if (ingestionCompleted) {
    currentStep = 'Implement';
  } else if (baselineLocked) {
    currentStep = 'Implement';
  } else if (categorizationLocked) {
    currentStep = 'Select';
  } else if (hasUploads) {
    currentStep = 'Categorize';
  }

  // Compute next step
  let nextStep: GatingResult = { allowed: false, reason: 'Workflow complete' };

  if (!hasUploads) {
    nextStep = { allowed: true, nextAction: 'Add Sources', route: `/company/systems/${system.id}/overview` };
  } else if (!categorizationLocked) {
    nextStep = canLockCategorization;
  } else if (!baselineLocked) {
    nextStep = canLockBaseline;
  } else if (!ingestionCompleted && hasUploads) {
    nextStep = canStartIngestion;
  } else if (!hasCd && ingestionCompleted) {
    nextStep = canGenerateCD;
  } else if (!hasSsp && hasCd) {
    nextStep = canGenerateSSP;
  } else if (!hasSap && hasSsp) {
    nextStep = canGenerateSAP;
  } else if (!assessmentCompleted) {
    nextStep = canRunAssessment;
  } else if (!hasSar && assessmentCompleted) {
    nextStep = canGenerateSAR;
  } else if (!hasPoam && hasSar) {
    nextStep = canGeneratePOAM;
  } else if (!hasAuthzDecision) {
    nextStep = canAuthorize;
  }

  return {
    canLockCategorization,
    canLockBaseline,
    canStartIngestion,
    canGenerateCD,
    canGenerateSSP,
    canGenerateSAP,
    canRunAssessment,
    canGenerateSAR,
    canGeneratePOAM,
    canAuthorize,
    currentStep,
    nextStep,
    overallStatus,
  };
}
