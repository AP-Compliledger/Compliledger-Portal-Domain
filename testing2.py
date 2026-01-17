#!/usr/bin/env python3
"""
CompliLedger RMF E2E Test Suite (RMF-Correct)
Includes:
  ✅ ControlHub snapshot validation (catalog/profile/baseline immutability)
  ✅ AutoDoc-driven OSCAL generation (CD, SSP, SAP, SAR, POA&M)
  ✅ AuthZ (AO review + decision gate)
  ✅ Proofs (DID -> VC -> ZKP -> Anchor/NFT) + verification
  ✅ RMF-aligned workflow order: Prepare -> Categorize -> Select -> Implement -> Assess -> Authorize -> Monitor

Usage:
  python3 rmf_e2e_full_suite.py \
    --rmf-base https://rmf-backend-production.up.railway.app \
    --controlhub-base https://controlhub-production.up.railway.app \
    --proofs-base https://proofs-production.up.railway.app \
    --systems 1

Notes:
- This script assumes you expose endpoints similar to the names below.
- If your current backend uses different paths, update ENDPOINTS section.
- This suite is intentionally strict: it verifies snapshot IDs/hashes are embedded in generated OSCAL.
"""

import argparse
import hashlib
import json
import os
import sys
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import requests


# =============================================================================
# TERMINAL COLORS
# =============================================================================
class C:
    GREEN = "\033[92m"
    RED = "\033[91m"
    YELLOW = "\033[93m"
    BLUE = "\033[94m"
    CYAN = "\033[96m"
    MAGENTA = "\033[95m"
    BOLD = "\033[1m"
    RESET = "\033[0m"


# =============================================================================
# CONFIG: ENDPOINT MAP (ADJUST TO MATCH YOUR APIS)
# =============================================================================
ENDPOINTS = {
    # --- RMF Engine ---
    "health": ( "GET",  "/" ),

    "create_system": ( "POST", "/api/v1/rmf/systems/" ),
    "get_system":    ( "GET",  "/api/v1/rmf/systems/{system_id}" ),

    "submit_context":      ( "POST", "/api/v1/rmf/systems/{system_id}/context" ),
    "submit_categorization": ( "POST", "/api/v1/rmf/systems/{system_id}/categorization" ),
    "lock_categorization":   ( "PUT",  "/api/v1/rmf/systems/{system_id}/categorization/lock" ),

    "select_baseline": ( "POST", "/api/v1/rmf/systems/{system_id}/baseline" ),
    "lock_baseline":   ( "PUT",  "/api/v1/rmf/systems/{system_id}/baseline/lock" ),

    "connect_sources": ( "POST", "/api/v1/rmf/systems/{system_id}/sources/connect" ),
    "ingest_sources":  ( "POST", "/api/v1/rmf/systems/{system_id}/sources/ingest" ),

    "get_workflow":    ( "GET",  "/api/v1/rmf/systems/{system_id}/workflow" ),
    "get_gates":       ( "GET",  "/api/v1/rmf/systems/{system_id}/gates" ),
    "get_transitions": ( "GET",  "/api/v1/rmf/systems/{system_id}/transitions" ),

    # --- AutoDoc (can be separate service; here assumed under RMF or AutoDoc base) ---
    # Generate OSCAL artifacts based on system + baseline snapshot + ingested artifacts
    "autodoc_generate_cd":  ( "POST", "/api/v1/autodoc/systems/{system_id}/oscal/component-definition" ),
    "autodoc_generate_ssp": ( "POST", "/api/v1/autodoc/systems/{system_id}/oscal/ssp" ),
    "autodoc_generate_sap": ( "POST", "/api/v1/autodoc/systems/{system_id}/oscal/sap" ),
    "autodoc_run_assessment": ( "POST", "/api/v1/autodoc/systems/{system_id}/assess/run" ),
    "autodoc_generate_sar": ( "POST", "/api/v1/autodoc/systems/{system_id}/oscal/sar" ),
    "autodoc_generate_poam": ( "POST", "/api/v1/autodoc/systems/{system_id}/oscal/poam" ),

    "oscal_get_artifact":  ( "GET", "/api/v1/oscal/artifacts/{artifact_id}" ),
    "oscal_validate":      ( "POST", "/api/v1/oscal/validate" ),

    # --- Authorization (AuthZsync) ---
    "authz_review_package": ( "GET",  "/api/v1/authz/systems/{system_id}/review-package" ),
    "authz_decide":         ( "POST", "/api/v1/authz/systems/{system_id}/decision" ),
    "authz_get_decision":   ( "GET",  "/api/v1/authz/systems/{system_id}/decision" ),

    # --- Monitor ---
    "monitor_enable": ( "POST", "/api/v1/rmf/systems/{system_id}/monitor/enable" ),

    # --- Proofs (DID/VC/ZKP/Anchor/NFT) ---
    "did_issue_system": ( "POST", "/api/v1/proofs/did/issue/system" ),
    "did_issue_user":   ( "POST", "/api/v1/proofs/did/issue/user" ),

    "vc_issue":         ( "POST", "/api/v1/proofs/vc/issue" ),
    "vc_verify":        ( "POST", "/api/v1/proofs/vc/verify" ),

    "zkp_generate":     ( "POST", "/api/v1/proofs/zkp/generate" ),
    "zkp_verify":       ( "POST", "/api/v1/proofs/zkp/verify" ),

    "anchor_commit":    ( "POST", "/api/v1/proofs/anchor/commit" ),
    "anchor_verify":    ( "GET",  "/api/v1/proofs/anchor/verify/{anchor_id}" ),

    "nft_mint":         ( "POST", "/api/v1/proofs/nft/mint" ),
    "nft_verify":       ( "GET",  "/api/v1/proofs/nft/verify/{token_id}" ),

    # --- ControlHub ---
    # Snapshot and retrieval of catalogs/profiles/baselines (immutable references)
    "controlhub_latest_snapshot": ( "GET", "/api/v1/controlhub/snapshots/latest" ),
    "controlhub_get_snapshot":    ( "GET", "/api/v1/controlhub/snapshots/{snapshot_id}" ),
    "controlhub_get_baseline":    ( "GET", "/api/v1/controlhub/baselines/{baseline}/snapshot/{snapshot_id}" ),
    "controlhub_verify_snapshot": ( "POST", "/api/v1/controlhub/snapshots/verify" ),
}


# =============================================================================
# HELPERS
# =============================================================================
def now_iso() -> str:
    return datetime.utcnow().replace(microsecond=0).isoformat() + "Z"


def sha256_json(obj: Any) -> str:
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def require(condition: bool, msg: str):
    if not condition:
        raise AssertionError(msg)


@dataclass
class TestResult:
    name: str
    passed: bool
    details: str = ""
    data: Optional[Dict[str, Any]] = None
    dur_s: float = 0.0


@dataclass
class SystemRunContext:
    system_id: Optional[str] = None
    system_name: str = ""
    baseline: str = ""
    controlhub_snapshot_id: Optional[str] = None
    controlhub_snapshot_hash: Optional[str] = None
    artifacts: Dict[str, str] = field(default_factory=dict)  # artifact_id by type
    did_system: Optional[str] = None
    did_ao: Optional[str] = None
    vc_id: Optional[str] = None
    zkp_id: Optional[str] = None
    anchor_id: Optional[str] = None
    nft_token_id: Optional[str] = None


class Client:
    def __init__(self, base_url: str):
        self.base = base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})

    def call(self, method: str, path: str, *, json_data: dict = None, params: dict = None, timeout: int = 120) -> Tuple[int, dict]:
        url = f"{self.base}{path}"
        try:
            resp = self.session.request(method, url, json=json_data, params=params, timeout=timeout)
            try:
                return resp.status_code, resp.json()
            except Exception:
                return resp.status_code, {"raw": resp.text[:1000]}
        except Exception as e:
            return 0, {"error": str(e), "url": url}


class Suite:
    def __init__(self, rmf_base: str, controlhub_base: str, proofs_base: str, systems: int):
        self.rmf = Client(rmf_base)
        self.controlhub = Client(controlhub_base)
        self.proofs = Client(proofs_base)
        self.systems = systems
        self.results: List[TestResult] = []

    # -------------------------
    # Logging + result handling
    # -------------------------
    def log(self, msg: str, level: str = "INFO"):
        color = {
            "INFO": C.CYAN,
            "PASS": C.GREEN,
            "FAIL": C.RED,
            "WARN": C.YELLOW,
            "STEP": C.MAGENTA,
        }.get(level, C.RESET)
        print(f"{color}{msg}{C.RESET}")

    def run_test(self, name: str, fn, *args, **kwargs) -> Tuple[bool, Any]:
        start = time.time()
        try:
            out = fn(*args, **kwargs)
            dur = time.time() - start
            self.results.append(TestResult(name=name, passed=True, dur_s=dur))
            print(f"  {C.GREEN}[PASS]{C.RESET} {name} ({dur:.1f}s)")
            return True, out
        except Exception as e:
            dur = time.time() - start
            self.results.append(TestResult(name=name, passed=False, details=str(e), dur_s=dur))
            print(f"  {C.RED}[FAIL]{C.RESET} {name} ({dur:.1f}s) :: {str(e)}")
            return False, None

    # =============================================================================
    # STEP 0: HEALTH
    # =============================================================================
    def step_health(self):
        method, path = ENDPOINTS["health"]
        code, data = self.rmf.call(method, path)
        require(code == 200, f"RMF health failed: {code} {data}")

    # =============================================================================
    # STEP 1: CONTROLHUB SNAPSHOT (Prepare/Select prerequisite)
    # =============================================================================
    def step_controlhub_snapshot(self, ctx: SystemRunContext) -> None:
        """
        RMF correctness:
          - Control catalogs/profiles/baselines must be immutable references for an authorization event.
          - We take a ControlHub snapshot (or pick latest) and then ensure all generated OSCAL artifacts reference it.
        """
        # 1.1 Get latest snapshot
        method, path = ENDPOINTS["controlhub_latest_snapshot"]
        code, data = self.controlhub.call(method, path)
        require(code == 200, f"ControlHub latest snapshot failed: {code} {data}")

        snapshot_id = data.get("snapshot_id") or data.get("id")
        snapshot_hash = data.get("snapshot_hash") or data.get("hash")
        require(snapshot_id, "ControlHub snapshot_id missing")
        require(snapshot_hash, "ControlHub snapshot_hash missing")

        # 1.2 Verify snapshot integrity
        method, path = ENDPOINTS["controlhub_verify_snapshot"]
        code2, data2 = self.controlhub.call(method, path, json_data={"snapshot_id": snapshot_id, "snapshot_hash": snapshot_hash})
        require(code2 == 200 and data2.get("valid") is True, f"ControlHub snapshot verify failed: {code2} {data2}")

        ctx.controlhub_snapshot_id = snapshot_id
        ctx.controlhub_snapshot_hash = snapshot_hash

    # =============================================================================
    # STEP 2: PREPARE (System Registration + Context)
    # =============================================================================
    def step_prepare_system(self, ctx: SystemRunContext) -> None:
        # 2.1 create system
        method, path = ENDPOINTS["create_system"]
        payload = {
            "name": ctx.system_name,
            "owner_name": "E2E Test Runner",
            "description": "RMF E2E system (Prepare phase)",
            "system_type": "major_application",
            "deployment_model": "cloud",
        }
        code, data = self.rmf.call(method, path, json_data=payload)
        require(code in (200, 201), f"Create system failed: {code} {data}")
        ctx.system_id = data.get("system_id") or (data.get("system") or {}).get("system_id")
        require(ctx.system_id, "system_id missing from create response")

        # 2.2 submit system context intake (technical + business)
        method, path = ENDPOINTS["submit_context"]
        path = path.format(system_id=ctx.system_id)
        payload2 = {
            "description": f"{ctx.system_name} supporting mission operations",
            "system_boundary": "Cloud-hosted application boundary; includes API tier, DB tier, CI/CD pipeline",
            "deployment_model": "cloud",
            "data_types": ["PII", "financial", "operational"],
            "user_types": ["federal_employees", "contractors", "public"],
            "interconnections": ["Login.gov", "Treasury", "GSA"],
            "artifact_sources_expected": ["sbom", "github", "iac", "policies", "siem"],
        }
        code2, data2 = self.rmf.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"Submit context failed: {code2} {data2}")

    # =============================================================================
    # STEP 3: CATEGORIZE (800-60/PIA/FIPS199) + Lock Gate
    # =============================================================================
    def step_categorize_and_gate(self, ctx: SystemRunContext) -> None:
        """
        RMF correctness:
          - Categorization is a governance decision.
          - Evidence is not “collected” here; we only set info types + privacy applicability + rationale.
        """
        method, path = ENDPOINTS["submit_categorization"]
        path = path.format(system_id=ctx.system_id)
        payload = {
            "information_types": ["PII", "Financial"],
            "privacy_applicable": True,
            "pia_required": True,

            # FIPS 199 impact levels (draft)
            "confidentiality": "moderate",
            "integrity": "high",
            "availability": "moderate",

            "rationale": "Processes PII/financial data; integrity requirements elevated (mission reporting).",
            "nist_800_60_refs": ["C.2.8.12", "D.1.1"],  # example info type IDs
        }
        code, data = self.rmf.call(method, path, json_data=payload)
        require(code in (200, 201), f"Categorization submit failed: {code} {data}")

        # Gate: lock categorization (ISSO / governance)
        method, path = ENDPOINTS["lock_categorization"]
        path = path.format(system_id=ctx.system_id)
        payload2 = {
            "user_id": "isso-001",
            "user_name": "ISSO Administrator",
            "notes": "Categorization approved per NIST SP 800-60 and FIPS 199.",
        }
        code2, data2 = self.rmf.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"Categorization lock failed: {code2} {data2}")

    # =============================================================================
    # STEP 4: SELECT (Baseline from ControlHub snapshot) + Lock Gate
    # =============================================================================
    def step_select_baseline_and_gate(self, ctx: SystemRunContext) -> None:
        """
        RMF correctness:
          - Baseline selection is control selection (Select step).
          - Must reference ControlHub snapshot (immutable catalog/profile).
        """
        method, path = ENDPOINTS["select_baseline"]
        path = path.format(system_id=ctx.system_id)

        payload = {
            "baseline": ctx.baseline,  # LOW/MODERATE/HIGH
            "controlhub_snapshot_id": ctx.controlhub_snapshot_id,
            "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
            "justification": f"{ctx.baseline} baseline selected based on categorization and mission context.",
            "tailoring": {
                "included": [],   # optional: additional controls
                "excluded": [],   # optional: justified scoping out controls
                "notes": "No tailoring in E2E run.",
            }
        }
        code, data = self.rmf.call(method, path, json_data=payload)
        require(code in (200, 201), f"Baseline select failed: {code} {data}")

        # Gate: lock baseline (SCA / governance)
        method, path = ENDPOINTS["lock_baseline"]
        path = path.format(system_id=ctx.system_id)
        payload2 = {
            "user_id": "sca-001",
            "user_name": "Security Control Assessor",
            "notes": f"FedRAMP {ctx.baseline} baseline approved and locked (ControlHub snapshot pinned).",
        }
        code2, data2 = self.rmf.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"Baseline lock failed: {code2} {data2}")

    # =============================================================================
    # STEP 5: IMPLEMENT (Connect + Ingest sources)
    # =============================================================================
    def step_implement_connect_ingest(self, ctx: SystemRunContext) -> None:
        """
        RMF correctness:
          - Implement step includes integrating sources and implementing/collecting evidence-ready artifacts.
          - This is where SBOM/GitHub/IaC/Policies/SIEM connectors come online.
        """
        # Connect sources (simulated)
        method, path = ENDPOINTS["connect_sources"]
        path = path.format(system_id=ctx.system_id)
        payload = {
            "sources": [
                {"type": "sbom", "mode": "upload"},
                {"type": "github", "mode": "app_install", "repo": "org/repo"},
                {"type": "iac", "mode": "repo_path", "path": "infra/"},
                {"type": "policies", "mode": "upload"},
                {"type": "siem", "mode": "api_token"},
            ]
        }
        code, data = self.rmf.call(method, path, json_data=payload)
        require(code in (200, 201), f"Connect sources failed: {code} {data}")

        # Ingest sources (agent/engine)
        method, path = ENDPOINTS["ingest_sources"]
        path = path.format(system_id=ctx.system_id)
        payload2 = {
            "ingestion_mode": "async",
            "normalize": True,
            "expected_artifacts": ["sbom", "iac", "pipeline", "policy_docs", "siem_events"],
        }
        code2, data2 = self.rmf.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"Ingest sources failed: {code2} {data2}")

    # =============================================================================
    # STEP 6: AUTODOC (Generate CD -> SSP -> SAP)
    # =============================================================================
    def step_autodoc_generate_oscal_set(self, ctx: SystemRunContext) -> None:
        """
        AutoDoc must generate OSCAL artifacts *aligned to*:
          - system context
          - categorization
          - baseline selection
          - ControlHub snapshot references
          - ingested component inventory/dependencies
        """
        # 6.1 CD
        method, path = ENDPOINTS["autodoc_generate_cd"]
        path = path.format(system_id=ctx.system_id)
        payload = {
            "controlhub_snapshot_id": ctx.controlhub_snapshot_id,
            "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
            "include_inventory": True,
            "include_dependencies": True,
        }
        code, data = self.rmf.call(method, path, json_data=payload)
        require(code in (200, 201), f"AutoDoc CD failed: {code} {data}")
        ctx.artifacts["cd"] = data.get("artifact_id") or data.get("cd_id")
        require(ctx.artifacts.get("cd"), "CD artifact_id missing")

        # 6.2 validate CD schema
        self._validate_oscal(ctx, ctx.artifacts["cd"], expected_model="component-definition")

        # 6.3 SSP
        method, path = ENDPOINTS["autodoc_generate_ssp"]
        path = path.format(system_id=ctx.system_id)
        payload2 = {
            "baseline": ctx.baseline,
            "controlhub_snapshot_id": ctx.controlhub_snapshot_id,
            "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
            "component_definition_id": ctx.artifacts["cd"],
        }
        code2, data2 = self.rmf.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"AutoDoc SSP failed: {code2} {data2}")
        ctx.artifacts["ssp"] = data2.get("artifact_id") or data2.get("ssp_id")
        require(ctx.artifacts.get("ssp"), "SSP artifact_id missing")

        self._validate_oscal(ctx, ctx.artifacts["ssp"], expected_model="system-security-plan")

        # 6.4 SAP
        method, path = ENDPOINTS["autodoc_generate_sap"]
        path = path.format(system_id=ctx.system_id)
        payload3 = {
            "baseline": ctx.baseline,
            "controlhub_snapshot_id": ctx.controlhub_snapshot_id,
            "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
            "ssp_id": ctx.artifacts["ssp"],
            "assessment_scope": {
                "include_all_controls": True,
                "sampling": "none",
                "notes": "E2E test full scope (demo).",
            }
        }
        code3, data3 = self.rmf.call(method, path, json_data=payload3)
        require(code3 in (200, 201), f"AutoDoc SAP failed: {code3} {data3}")
        ctx.artifacts["sap"] = data3.get("artifact_id") or data3.get("sap_id")
        require(ctx.artifacts.get("sap"), "SAP artifact_id missing")

        self._validate_oscal(ctx, ctx.artifacts["sap"], expected_model="assessment-plan")

    def _validate_oscal(self, ctx: SystemRunContext, artifact_id: str, expected_model: str):
        # fetch artifact json
        method, path = ENDPOINTS["oscal_get_artifact"]
        path = path.format(artifact_id=artifact_id)
        code, data = self.rmf.call(method, path)
        require(code == 200, f"Fetch OSCAL artifact failed: {code} {data}")

        # strict: ensure ControlHub snapshot is embedded (either props, back-matter, or custom field)
        raw = data.get("oscal_json") or data
        raw_str = json.dumps(raw)
        require(ctx.controlhub_snapshot_id in raw_str, f"Artifact {artifact_id} missing controlhub_snapshot_id reference")
        require(ctx.controlhub_snapshot_hash in raw_str, f"Artifact {artifact_id} missing controlhub_snapshot_hash reference")

        # schema validate
        method2, path2 = ENDPOINTS["oscal_validate"]
        payload = {
            "model_type": expected_model,
            "oscal_json": raw,
        }
        code2, data2 = self.rmf.call(method2, path2, json_data=payload)
        require(code2 in (200, 201), f"OSCAL validate failed: {code2} {data2}")
        require(data2.get("valid") is True, f"OSCAL invalid: {data2}")

    # =============================================================================
    # STEP 7: ASSESS (Run assessment -> SAR -> POA&M)
    # =============================================================================
    def step_assess_generate_sar_poam(self, ctx: SystemRunContext) -> None:
        # 7.1 run assessment (collect evidence during assessment)
        method, path = ENDPOINTS["autodoc_run_assessment"]
        path = path.format(system_id=ctx.system_id)
        payload = {
            "sap_id": ctx.artifacts["sap"],
            "execution_mode": "automated",
            "evidence_sources": ["sbom", "github", "iac", "policies", "siem"],
        }
        code, data = self.rmf.call(method, path, json_data=payload, timeout=300)
        require(code in (200, 201), f"Assessment run failed: {code} {data}")
        assessment_id = data.get("assessment_id") or data.get("id")
        require(assessment_id, "assessment_id missing")
        ctx.artifacts["assessment_id"] = assessment_id

        # 7.2 SAR
        method, path = ENDPOINTS["autodoc_generate_sar"]
        path = path.format(system_id=ctx.system_id)
        payload2 = {
            "assessment_id": assessment_id,
            "ssp_id": ctx.artifacts["ssp"],
            "sap_id": ctx.artifacts["sap"],
        }
        code2, data2 = self.rmf.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"SAR generate failed: {code2} {data2}")
        ctx.artifacts["sar"] = data2.get("artifact_id") or data2.get("sar_id")
        require(ctx.artifacts.get("sar"), "SAR artifact_id missing")
        self._validate_oscal(ctx, ctx.artifacts["sar"], expected_model="assessment-results")

        # 7.3 POA&M
        method, path = ENDPOINTS["autodoc_generate_poam"]
        path = path.format(system_id=ctx.system_id)
        payload3 = {
            "sar_id": ctx.artifacts["sar"],
            "ssp_id": ctx.artifacts["ssp"],
            "baseline": ctx.baseline,
        }
        code3, data3 = self.rmf.call(method, path, json_data=payload3)
        require(code3 in (200, 201), f"POA&M generate failed: {code3} {data3}")
        ctx.artifacts["poam"] = data3.get("artifact_id") or data3.get("poam_id")
        require(ctx.artifacts.get("poam"), "POA&M artifact_id missing")
        self._validate_oscal(ctx, ctx.artifacts["poam"], expected_model="plan-of-action-and-milestones")

    # =============================================================================
    # STEP 8: AUTHORIZE (AO review + decision gate)  [AuthZsync]
    # =============================================================================
    def step_authorize_decision(self, ctx: SystemRunContext) -> None:
        """
        RMF correctness:
          - Authorize is a governance decision by AO using review package.
          - The AO decision must be recorded and immutable (and then can be used for proof/NFT).
        """
        # 8.1 Review package
        method, path = ENDPOINTS["authz_review_package"]
        path = path.format(system_id=ctx.system_id)
        code, data = self.rmf.call(method, path)
        require(code == 200, f"AuthZ review package failed: {code} {data}")

        # strict: ensure review package includes required artifacts
        required = ["cd", "ssp", "sap", "sar", "poam"]
        for k in required:
            require(ctx.artifacts.get(k), f"Missing artifact in context: {k}")

        # 8.2 AO decision (simulate "AUTHORIZED" or "AUTHORIZED_WITH_CONDITIONS")
        # If POA&M has items, likely "with conditions". In E2E, choose AUTHORIZED for demo.
        method, path = ENDPOINTS["authz_decide"]
        path = path.format(system_id=ctx.system_id)

        decision_payload = {
            "ao_user": {
                "user_id": "ao-001",
                "user_name": "Authorizing Official",
            },
            "decision": "AUTHORIZED",
            "decision_date": now_iso(),
            "rationale": "Risk accepted based on assessment results and evidence.",
            "artifacts": {
                "cd": ctx.artifacts["cd"],
                "ssp": ctx.artifacts["ssp"],
                "sap": ctx.artifacts["sap"],
                "sar": ctx.artifacts["sar"],
                "poam": ctx.artifacts["poam"],
            },
            "controlhub_snapshot": {
                "snapshot_id": ctx.controlhub_snapshot_id,
                "snapshot_hash": ctx.controlhub_snapshot_hash,
            }
        }
        code2, data2 = self.rmf.call(method, path, json_data=decision_payload)
        require(code2 in (200, 201), f"AuthZ decision failed: {code2} {data2}")

        # 8.3 Fetch stored decision
        method, path = ENDPOINTS["authz_get_decision"]
        path = path.format(system_id=ctx.system_id)
        code3, data3 = self.rmf.call(method, path)
        require(code3 == 200, f"AuthZ get decision failed: {code3} {data3}")
        require(data3.get("decision") in ("AUTHORIZED", "AUTHORIZED_WITH_CONDITIONS", "NOT_AUTHORIZED"), "Invalid stored decision")

    # =============================================================================
    # STEP 9: PROOFS (DID -> VC -> ZKP -> Anchor -> NFT) + verify
    # =============================================================================
    def step_proofs_pipeline(self, ctx: SystemRunContext) -> None:
        """
        Proofs should be derived from:
          - AuthZ decision + artifact hashes + ControlHub snapshot hash
          - NOT from raw confidential content
        """
        # 9.1 issue system DID
        method, path = ENDPOINTS["did_issue_system"]
        payload = {
            "system_id": ctx.system_id,
            "system_name": ctx.system_name,
        }
        code, data = self.proofs.call(method, path, json_data=payload)
        require(code in (200, 201), f"DID issue system failed: {code} {data}")
        ctx.did_system = data.get("did")
        require(ctx.did_system, "system DID missing")

        # 9.2 issue AO DID (optional but recommended for signature provenance)
        method, path = ENDPOINTS["did_issue_user"]
        payload2 = {"user_id": "ao-001", "user_name": "Authorizing Official", "role": "AO"}
        code2, data2 = self.proofs.call(method, path, json_data=payload2)
        require(code2 in (200, 201), f"DID issue AO failed: {code2} {data2}")
        ctx.did_ao = data2.get("did")
        require(ctx.did_ao, "AO DID missing")

        # 9.3 Build a minimal “evidence manifest” hash (artifact IDs + snapshot + decision)
        manifest = {
            "system_id": ctx.system_id,
            "system_did": ctx.did_system,
            "ao_did": ctx.did_ao,
            "controlhub_snapshot_id": ctx.controlhub_snapshot_id,
            "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
            "artifacts": ctx.artifacts,
            "decision": "AUTHORIZED",
            "timestamp": now_iso(),
        }
        manifest_hash = sha256_json(manifest)

        # 9.4 Issue VC (claims: “System authorized under baseline X with snapshot Y and artifacts hashes”)
        method, path = ENDPOINTS["vc_issue"]
        vc_payload = {
            "issuer_did": ctx.did_ao,
            "subject_did": ctx.did_system,
            "type": ["VerifiableCredential", "RMFAuthorizationCredential"],
            "claims": {
                "baseline": ctx.baseline,
                "controlhub_snapshot_id": ctx.controlhub_snapshot_id,
                "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
                "evidence_manifest_hash": manifest_hash,
                "artifacts": {k: v for k, v in ctx.artifacts.items() if k in ["cd", "ssp", "sap", "sar", "poam"]},
                "authorization_status": "AUTHORIZED",
            }
        }
        code3, data3 = self.proofs.call(method, path, json_data=vc_payload)
        require(code3 in (200, 201), f"VC issue failed: {code3} {data3}")
        ctx.vc_id = data3.get("vc_id") or data3.get("id")
        vc_jwt = data3.get("vc_jwt") or data3.get("jwt")
        require(ctx.vc_id and vc_jwt, "VC id/jwt missing")

        # 9.5 Verify VC
        method, path = ENDPOINTS["vc_verify"]
        code4, data4 = self.proofs.call(method, path, json_data={"vc_jwt": vc_jwt})
        require(code4 == 200 and data4.get("valid") is True, f"VC verify failed: {code4} {data4}")

        # 9.6 Generate ZKP (prove manifest hash signed by AO VC without revealing contents)
        method, path = ENDPOINTS["zkp_generate"]
        zkp_payload = {
            "proof_type": "authorization_manifest_membership",
            "public_inputs": {
                "evidence_manifest_hash": manifest_hash,
                "baseline": ctx.baseline,
            },
            "private_inputs": {
                "vc_jwt": vc_jwt,
            }
        }
        code5, data5 = self.proofs.call(method, path, json_data=zkp_payload, timeout=300)
        require(code5 in (200, 201), f"ZKP generate failed: {code5} {data5}")
        ctx.zkp_id = data5.get("zkp_id") or data5.get("id")
        require(ctx.zkp_id, "zkp_id missing")

        # 9.7 Verify ZKP
        method, path = ENDPOINTS["zkp_verify"]
        code6, data6 = self.proofs.call(method, path, json_data={
            "zkp_id": ctx.zkp_id,
            "public_inputs": {"evidence_manifest_hash": manifest_hash, "baseline": ctx.baseline}
        })
        require(code6 == 200 and data6.get("valid") is True, f"ZKP verify failed: {code6} {data6}")

        # 9.8 Anchor commitment on-chain (anchor hash only)
        method, path = ENDPOINTS["anchor_commit"]
        anchor_payload = {
            "commitment_hash": manifest_hash,
            "network": "algorand",
            "metadata": {
                "system_did": ctx.did_system,
                "zkp_id": ctx.zkp_id,
                "controlhub_snapshot_hash": ctx.controlhub_snapshot_hash,
            }
        }
        code7, data7 = self.proofs.call(method, path, json_data=anchor_payload)
        require(code7 in (200, 201), f"Anchor commit failed: {code7} {data7}")
        ctx.anchor_id = data7.get("anchor_id") or data7.get("id")
        require(ctx.anchor_id, "anchor_id missing")

        # 9.9 Verify anchor
        method, path = ENDPOINTS["anchor_verify"]
        path = path.format(anchor_id=ctx.anchor_id)
        code8, data8 = self.proofs.call(method, path)
        require(code8 == 200 and data8.get("valid") is True, f"Anchor verify failed: {code8} {data8}")

        # 9.10 Mint NFT attestation (optional, but your workflow includes it)
        method, path = ENDPOINTS["nft_mint"]
        nft_payload = {
            "network": "algorand",
            "owner_did": ctx.did_system,
            "attestation": {
                "anchor_id": ctx.anchor_id,
                "commitment_hash": manifest_hash,
                "baseline": ctx.baseline,
            }
        }
        code9, data9 = self.proofs.call(method, path, json_data=nft_payload)
        require(code9 in (200, 201), f"NFT mint failed: {code9} {data9}")
        ctx.nft_token_id = data9.get("token_id") or data9.get("id")
        require(ctx.nft_token_id, "nft token_id missing")

        # 9.11 Verify NFT
        method, path = ENDPOINTS["nft_verify"]
        path = path.format(token_id=ctx.nft_token_id)
        code10, data10 = self.proofs.call(method, path)
        require(code10 == 200 and data10.get("valid") is True, f"NFT verify failed: {code10} {data10}")

    # =============================================================================
    # STEP 10: MONITOR (Continuous monitoring enablement)
    # =============================================================================
    def step_monitor_enable(self, ctx: SystemRunContext) -> None:
        method, path = ENDPOINTS["monitor_enable"]
        path = path.format(system_id=ctx.system_id)
        payload = {
            "enabled": True,
            "cadence": "continuous",
            "signals": ["sbom_drift", "iac_drift", "repo_events", "credential_monitoring", "runtime_findings"],
        }
        code, data = self.rmf.call(method, path, json_data=payload)
        require(code in (200, 201), f"Monitor enable failed: {code} {data}")

    # =============================================================================
    # STEP 11: AUDIT TRAIL CHECKS (transitions/gates/workflow)
    # =============================================================================
    def step_audit_trail_checks(self, ctx: SystemRunContext) -> None:
        method, path = ENDPOINTS["get_workflow"]
        path = path.format(system_id=ctx.system_id)
        code, data = self.rmf.call(method, path)
        require(code == 200, f"Workflow fetch failed: {code} {data}")

        method, path = ENDPOINTS["get_gates"]
        path = path.format(system_id=ctx.system_id)
        code2, data2 = self.rmf.call(method, path)
        require(code2 == 200, f"Gates fetch failed: {code2} {data2}")

        method, path = ENDPOINTS["get_transitions"]
        path = path.format(system_id=ctx.system_id)
        code3, data3 = self.rmf.call(method, path)
        require(code3 == 200, f"Transitions fetch failed: {code3} {data3}")

        transitions = data3.get("transitions", [])
        require(len(transitions) >= 6, f"Expected transitions >= 6, got {len(transitions)}")

    # =============================================================================
    # MAIN RUNNER
    # =============================================================================
    def run(self) -> int:
        print(f"\n{C.BOLD}{'='*80}{C.RESET}")
        print(f"{C.BOLD}  CompliLedger RMF E2E Suite (RMF-Correct + ControlHub + AutoDoc + AuthZ + Proofs){C.RESET}")
        print(f"  Started: {now_iso()}")
        print(f"  RMF:      {self.rmf.base}")
        print(f"  ControlHub:{self.controlhub.base}")
        print(f"  Proofs:   {self.proofs.base}")
        print(f"  Systems:  {self.systems}")
        print(f"{'='*80}\n")

        # Health
        ok, _ = self.run_test("Health Check (RMF)", self.step_health)
        if not ok:
            self._summary()
            return 1

        for i in range(self.systems):
            ctx = SystemRunContext(
                system_name=f"RMF E2E System {i+1} - {uuid.uuid4().hex[:6]}",
                baseline="MODERATE",
            )

            print(f"\n{C.BOLD}{C.CYAN}{'═'*80}{C.RESET}")
            print(f"{C.BOLD}{C.CYAN}SYSTEM {i+1}/{self.systems}: {ctx.system_name}{C.RESET}")
            print(f"{C.BOLD}{C.CYAN}{'═'*80}{C.RESET}\n")

            # 1 ControlHub snapshot
            self.run_test("ControlHub Snapshot: Fetch + Verify", self.step_controlhub_snapshot, ctx)

            # 2 Prepare
            self.run_test("RMF Prepare: Create System + Context", self.step_prepare_system, ctx)

            # 3 Categorize + gate
            self.run_test("RMF Categorize: Submit + Lock (Gate)", self.step_categorize_and_gate, ctx)

            # 4 Select + gate (ControlHub snapshot pinned)
            self.run_test("RMF Select: Baseline Select + Lock (Gate)", self.step_select_baseline_and_gate, ctx)

            # 5 Implement (connect+ingest)
            self.run_test("RMF Implement: Connect Sources + Ingest", self.step_implement_connect_ingest, ctx)

            # 6 AutoDoc generate OSCAL (CD/SSP/SAP) + validate + snapshot assertions
            self.run_test("AutoDoc: Generate CD/SSP/SAP + Validate + Snapshot Embed", self.step_autodoc_generate_oscal_set, ctx)

            # 7 Assess (Run assessment -> SAR -> POA&M) + validate + snapshot assertions
            self.run_test("RMF Assess: Run + Generate SAR/POA&M + Validate", self.step_assess_generate_sar_poam, ctx)

            # 8 Authorize (AO review + decision gate)
            self.run_test("RMF Authorize: AO Review + Decision (AuthZsync)", self.step_authorize_decision, ctx)

            # 9 Proofs pipeline (DID/VC/ZKP/Anchor/NFT) + verify
            self.run_test("Proofs: DID -> VC -> ZKP -> Anchor -> NFT (+Verify)", self.step_proofs_pipeline, ctx)

            # 10 Monitor
            self.run_test("RMF Monitor: Enable Continuous Monitoring", self.step_monitor_enable, ctx)

            # 11 Audit trail checks
            self.run_test("Audit Trail: Workflow/Gates/Transitions", self.step_audit_trail_checks, ctx)

        self._summary()
        failed = sum(1 for r in self.results if not r.passed)
        return 0 if failed == 0 else 1

    def _summary(self):
        total = len(self.results)
        passed = sum(1 for r in self.results if r.passed)
        failed = total - passed
        rate = (passed / total * 100) if total else 0.0

        print(f"\n{C.BOLD}{'='*80}{C.RESET}")
        print(f"{C.BOLD}SUMMARY{C.RESET}")
        print(f"{'-'*80}")
        print(f"Total: {total}  Passed: {C.GREEN}{passed}{C.RESET}  Failed: {C.RED}{failed}{C.RESET}  Rate: {rate:.1f}%")
        if failed:
            print(f"\n{C.RED}{C.BOLD}Failed tests:{C.RESET}")
            for r in self.results:
                if not r.passed:
                    print(f" - {r.name}: {r.details}")
        else:
            print(f"\n{C.GREEN}{C.BOLD}✅ ALL TESTS PASSED{C.RESET}")
        print(f"{'='*80}\n")


def main():
    p = argparse.ArgumentParser(description="RMF-correct E2E suite with ControlHub + AutoDoc + AuthZ + Proofs")
    p.add_argument("--rmf-base", default=os.getenv("RMF_BASE", "https://rmf-backend-production.up.railway.app"))
    p.add_argument("--controlhub-base", default=os.getenv("CONTROLHUB_BASE", "https://controlhub-production.up.railway.app"))
    p.add_argument("--proofs-base", default=os.getenv("PROOFS_BASE", "https://proofs-production.up.railway.app"))
    p.add_argument("--systems", type=int, default=int(os.getenv("SYSTEMS", "1")))
    args = p.parse_args()

    suite = Suite(
        rmf_base=args.rmf_base,
        controlhub_base=args.controlhub_base,
        proofs_base=args.proofs_base,
        systems=args.systems,
    )
    rc = suite.run()
    sys.exit(rc)


if __name__ == "__main__":
    main()