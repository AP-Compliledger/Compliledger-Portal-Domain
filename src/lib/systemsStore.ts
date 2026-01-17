import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface SourceUpload {
  id: string;
  type: 'sbom' | 'smart_contract' | 'oscal' | 'policy' | 'iac';
  artifactId?: string;
  filename?: string;
  source: 'file' | 'paste' | 'github';
  createdAt: string;
}

export interface System {
  id: string;
  name: string;
  description?: string;
  environment?: string;
  owner?: string;
  createdAt: string;
  updatedAt: string;

  categorization: {
    status: 'draft' | 'locked';
    lockedBy?: string;
    lockedAt?: string;
    data?: {
      infoTypes?: string[];
      ciaImpact?: { confidentiality: string; integrity: string; availability: string };
      piaRequired?: boolean;
      notes?: string;
    };
  };

  baseline: {
    status: 'draft' | 'locked';
    level: 'low' | 'moderate' | 'high' | null;
    lockedBy?: string;
    lockedAt?: string;
    rationale?: string;
  };

  sourcesRegistered: {
    uploads: SourceUpload[];
    githubRepo?: string;
  };

  ingestion: {
    status: 'not_started' | 'queued' | 'running' | 'completed' | 'failed';
    lastRunAt?: string;
    logs: string[];
    inventorySummary?: {
      componentCount?: number;
      dependencyCount?: number;
    };
  };

  oscalArtifacts: {
    cd?: { url?: string; generatedAt?: string; valid?: boolean };
    ssp?: { url?: string; generatedAt?: string; valid?: boolean };
    sap?: { url?: string; generatedAt?: string; valid?: boolean };
    sar?: { url?: string; generatedAt?: string; valid?: boolean };
    poam?: { url?: string; generatedAt?: string; valid?: boolean };
    directoryUrl?: string;
  };

  assessmentRuns: Array<{
    id: string;
    status: 'queued' | 'running' | 'completed' | 'failed';
    startedAt: string;
    completedAt?: string;
    artifactHash?: string;
    directoryUrl?: string;
    summary?: {
      score?: number;
      passed?: number;
      failed?: number;
    };
  }>;

  poam: {
    items: Array<{
      id: string;
      controlId: string;
      title: string;
      severity: 'low' | 'moderate' | 'high' | 'critical';
      owner?: string;
      dueDate?: string;
      status: 'open' | 'in_progress' | 'closed';
    }>;
  };

  authzDecisions: Array<{
    id: string;
    decision: 'authorized' | 'authorized_with_conditions' | 'not_authorized';
    conditions?: string;
    notes?: string;
    attested: boolean;
    by: string;
    at: string;
  }>;

  auditEvents: Array<{
    id: string;
    type: string;
    actor: string;
    at: string;
    detail?: string;
  }>;
}

interface CreateSystemInput {
  name: string;
  description?: string;
  environment?: string;
  owner?: string;
  sources?: SourceUpload[];
}

interface SystemsStore {
  systems: System[];
  createSystem: (input: CreateSystemInput) => System;
  updateSystem: (id: string, updates: Partial<System>) => void;
  deleteSystem: (id: string) => void;
  getSystem: (id: string) => System | undefined;
}

const createDefaultSystem = (input: CreateSystemInput): System => {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: input.name,
    description: input.description,
    environment: input.environment,
    owner: input.owner,
    createdAt: now,
    updatedAt: now,
    categorization: { status: 'draft' },
    baseline: { status: 'draft', level: null },
    sourcesRegistered: {
      uploads: input.sources || [],
    },
    ingestion: { status: 'not_started', logs: [] },
    oscalArtifacts: {},
    assessmentRuns: [],
    poam: { items: [] },
    authzDecisions: [],
    auditEvents: [
      {
        id: crypto.randomUUID(),
        type: 'system_created',
        actor: 'user',
        at: now,
        detail: `System "${input.name}" created`,
      },
    ],
  };
};

export const useSystemsStore = create<SystemsStore>()(
  persist(
    (set, get) => ({
      systems: [],

      createSystem: (input: CreateSystemInput) => {
        const system = createDefaultSystem(input);
        set((state) => ({
          systems: [...state.systems, system],
        }));
        return system;
      },

      updateSystem: (id: string, updates: Partial<System>) => {
        set((state) => ({
          systems: state.systems.map((s) =>
            s.id === id
              ? { ...s, ...updates, updatedAt: new Date().toISOString() }
              : s
          ),
        }));
      },

      deleteSystem: (id: string) => {
        set((state) => ({
          systems: state.systems.filter((s) => s.id !== id),
        }));
      },

      getSystem: (id: string) => {
        return get().systems.find((s) => s.id === id);
      },
    }),
    {
      name: 'compliledger_systems_v1',
      version: 1,
    }
  )
);
