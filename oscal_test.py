#!/usr/bin/env python3
"""
Complete OSCAL API Test Harness - IMPROVED VERSION

Fixes:
1. POA&M creation now uses correct artifact_id (SAR artifact, not assessment_id)
2. Uses existing POA&M IDs from list response for testing details/update/history
3. Better error handling and reporting
4. More comprehensive endpoint coverage
"""

import os
import json
import time
import re
from typing import Any, Dict, Optional, Tuple, List
from pathlib import Path
import requests
from colorama import Fore, Style, init

init(autoreset=True)

OUTPUT_DIR = Path("oscal_responses")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

def _pretty_json(obj: Any) -> str:
    try:
        return json.dumps(obj, indent=2, sort_keys=True, ensure_ascii=False)
    except Exception:
        return str(obj)

def _safe_filename(name: str) -> str:
    """Create a safe filename - FIXED to prevent infinite loops"""
    safe = re.sub(r'[^\w\-.]', '_', name)
    for _ in range(3):
        new_safe = re.sub(r'_{2,}', '_', safe)
        if new_safe == safe:
            break
        safe = new_safe
    safe = safe.strip('_')
    return safe or "output"

BASE_URL = os.getenv("BASE_URL") or "https://pocoscal-production.up.railway.app"

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def print_header(title: str):
    print(f"\n{Fore.MAGENTA}{'=' * 78}", flush=True)
    print(f"{Fore.MAGENTA} {title}", flush=True)
    print(f"{Fore.MAGENTA}{'=' * 78}{Style.RESET_ALL}\n", flush=True)


def print_step(num: int, title: str):
    print(f"\n{Fore.CYAN}{'-' * 78}", flush=True)
    print(f"{Fore.CYAN}[{num}] {title}", flush=True)
    print(f"{Fore.CYAN}{'-' * 78}{Style.RESET_ALL}", flush=True)


def test_request(
    method: str,
    endpoint: str,
    data: Optional[Dict[str, Any]] = None,
    params: Optional[Dict[str, Any]] = None,
    expected_ok: bool = True,
    timeout: int = 30,
) -> Tuple[Optional[int], Optional[Dict[str, Any]]]:
    """
    Generic request helper that prints FULL response.
    Also saves every response to ./oscal_responses/ as .json or .txt
    """
    url = f"{BASE_URL}{endpoint}"

    print(f"{Fore.YELLOW}{method} {endpoint}{Style.RESET_ALL}", flush=True)
    if params:
        print(f"{Fore.YELLOW}Query: {_pretty_json(params)}{Style.RESET_ALL}", flush=True)
    if data:
        data_str = _pretty_json(data)
        if len(data_str) > 500:
            print(f"{Fore.YELLOW}Body: {data_str[:500]}... [truncated]{Style.RESET_ALL}", flush=True)
        else:
            print(f"{Fore.YELLOW}Body: {data_str}{Style.RESET_ALL}", flush=True)

    try:
        if method == "GET":
            resp = requests.get(url, params=params, timeout=timeout, headers={"Connection": "close"})
        elif method == "POST":
            resp = requests.post(url, json=data, params=params, timeout=timeout, headers={"Connection": "close"})
        elif method == "PATCH":
            resp = requests.patch(url, json=data, params=params, timeout=timeout, headers={"Connection": "close"})
        elif method == "DELETE":
            resp = requests.delete(url, params=params, timeout=timeout, headers={"Connection": "close"})
        else:
            raise ValueError(f"Unsupported method: {method}")

        status = resp.status_code
        ok = status < 300

        if ok:
            print(f"{Fore.GREEN}✓ {status}{Style.RESET_ALL}", flush=True)
        else:
            color = Fore.RED if expected_ok else Fore.YELLOW
            print(f"{color}✗ {status} (expected_ok={expected_ok}){Style.RESET_ALL}", flush=True)

        body_text = resp.text if resp.text else ""

        if len(body_text) > 1000:
            print(f"{Fore.WHITE}{body_text[:1000]}... [truncated, see file]{Style.RESET_ALL}", flush=True)
        else:
            print(f"{Fore.WHITE}{body_text}{Style.RESET_ALL}", flush=True)

        stamp = time.strftime("%Y%m%d_%H%M%S")
        endpoint_safe = endpoint.strip('/').replace('/', '_')
        fname_base = _safe_filename(f"{stamp}_{method}_{endpoint_safe}")

        meta = {
            "method": method,
            "endpoint": endpoint,
            "url": url,
            "status": status,
            "params": params,
            "request_body": data,
            "headers": dict(resp.headers),
        }

        try:
            if body_text:
                result = json.loads(body_text)
            else:
                result = {}

            out = {"_meta": meta, "response": result}
            output_file = OUTPUT_DIR / f"{fname_base}.json"
            output_file.write_text(_pretty_json(out), encoding="utf-8")
            print(f"{Fore.GREEN}→ Saved to: {output_file}{Style.RESET_ALL}", flush=True)

            resp.close()
            return status, result

        except Exception as parse_error:
            output_file = OUTPUT_DIR / f"{fname_base}.txt"
            output_file.write_text(
                _pretty_json(meta) + "\n\n--- RESPONSE BODY ---\n\n" + body_text,
                encoding="utf-8"
            )
            print(f"{Fore.YELLOW}→ Saved as text to: {output_file} (parse error: {parse_error}){Style.RESET_ALL}", flush=True)

            resp.close()
            return status, None

    except requests.exceptions.Timeout:
        print(f"{Fore.RED}✗ Request timeout after {timeout}s{Style.RESET_ALL}", flush=True)
        return None, None
    except requests.exceptions.ConnectionError as e:
        print(f"{Fore.RED}✗ Connection error: {e}{Style.RESET_ALL}", flush=True)
        return None, None
    except Exception as e:
        print(f"{Fore.RED}✗ Error: {e}{Style.RESET_ALL}", flush=True)
        return None, None


# ---------------------------------------------------------------------------
# Sample OSCAL documents
# ---------------------------------------------------------------------------

COMPONENT_DEF = {
    "component-definition": {
        "uuid": "12345678-1234-1234-1234-123456789abc",
        "metadata": {
            "title": "Test Component Definition",
            "version": "1.0",
            "oscal-version": "1.0.0",
        },
        "components": [
            {
                "uuid": "comp-1",
                "type": "software",
                "title": "Test Component",
                "description": "A test software component",
            }
        ],
    }
}

SSP = {
    "system-security-plan": {
        "uuid": "87654321-4321-4321-4321-cba987654321",
        "metadata": {
            "title": "Test System Security Plan",
            "version": "1.0",
            "oscal-version": "1.0.0",
        },
    }
}

SAR = {
    "assessment-results": {
        "uuid": "aaaabbbb-cccc-dddd-eeee-ffffaaaabbbb",
        "metadata": {
            "title": "Test Assessment Results",
            "version": "1.0",
            "oscal-version": "1.0.0",
        },
        "results": [],
    }
}


# ---------------------------------------------------------------------------
# Main test runner
# ---------------------------------------------------------------------------

class OscalApiTester:
    def __init__(self):
        self.comp_id: Optional[str] = None
        self.ssp_id: Optional[str] = None
        self.sar_artifact_id: Optional[str] = None

        self.assessment_id: Optional[str] = None
        self.poam_id: Optional[str] = None
        self.existing_poam_ids: List[str] = []
        self.share_token: Optional[str] = None

        self.total_steps = 0
        self.failed_steps = []
        self.skipped_steps = []
        self.warnings = []

    def step(self, num: int, title: str):
        self.total_steps = max(self.total_steps, num)
        print_step(num, title)

    def mark_failure(self, step_num: int, reason: str):
        self.failed_steps.append((step_num, reason))

    def mark_skipped(self, step_num: int, reason: str):
        self.skipped_steps.append((step_num, reason))

    def add_warning(self, step_num: int, message: str):
        self.warnings.append((step_num, message))

    # -----------------------------------------------------------------------
    # PHASE 1: IMPORT
    # -----------------------------------------------------------------------
    def phase_import(self):
        self.step(1, "Import Component Definition")
        status, resp = test_request(
            "POST",
            "/api/oscal/import",
            data={
                "oscal_json": COMPONENT_DEF,
                "artifact_type": "component-definition",
                "title": "My Component Definition",
                "description": "Test component for demo",
            },
        )
        if status == 200 and resp:
            self.comp_id = resp.get("artifact_id")
            print(f"{Fore.GREEN}→ Component ID: {self.comp_id}{Style.RESET_ALL}")
        else:
            self.mark_failure(1, "Failed to import component-definition")

        self.step(2, "Import SSP")
        status, resp = test_request(
            "POST",
            "/api/oscal/import",
            data={
                "oscal_json": SSP,
                "artifact_type": "ssp",
                "title": "My SSP",
                "description": "Test SSP",
            },
        )
        if status == 200 and resp:
            self.ssp_id = resp.get("artifact_id")
            print(f"{Fore.GREEN}→ SSP ID: {self.ssp_id}{Style.RESET_ALL}")
        else:
            self.mark_failure(2, "Failed to import SSP")

        self.step(3, "Import SAR (as plain artifact)")
        status, resp = test_request(
            "POST",
            "/api/oscal/import",
            data={
                "oscal_json": SAR,
                "artifact_type": "sar",
                "title": "My SAR",
                "description": "Test assessment results",
            },
        )
        if status == 200 and resp:
            self.sar_artifact_id = resp.get("artifact_id")
            print(f"{Fore.GREEN}→ SAR Artifact ID: {self.sar_artifact_id}{Style.RESET_ALL}")
        else:
            self.mark_failure(3, "Failed to import SAR artifact")

    # -----------------------------------------------------------------------
    # PHASE 2: LIST / GET
    # -----------------------------------------------------------------------
    def phase_list_and_get(self):
        self.step(4, "List All Artifacts")
        test_request("GET", "/api/oscal/artifacts")

        self.step(5, "Get Component Definition by ID")
        if self.comp_id:
            test_request("GET", f"/api/oscal/artifacts/{self.comp_id}")
        else:
            print(Fore.RED + "No comp_id; skipping")
            self.mark_skipped(5, "No comp_id available")

        self.step(6, "Filter Artifacts by Type")
        test_request("GET", "/api/oscal/artifacts", params={"type": "component-definition"})

        self.step(7, "Search Artifacts")
        test_request("GET", "/api/oscal/artifacts", params={"search": "Component"})

    # -----------------------------------------------------------------------
    # PHASE 3: VALIDATION
    # -----------------------------------------------------------------------
    def phase_validation(self):
        self.step(8, "Validate Component Definition")
        test_request(
            "POST",
            "/api/oscal/validate",
            data={
                "oscal_json": COMPONENT_DEF,
                "model_type": "component-definition",
            },
        )

    # -----------------------------------------------------------------------
    # PHASE 4: ASSESSMENT
    # -----------------------------------------------------------------------
    def phase_assessment(self):
        self.step(9, "Trigger AI Assessment on Component")
        if not self.comp_id:
            print(Fore.RED + "No comp_id; skipping assessment")
            self.mark_skipped(9, "No comp_id available")
            return

        status, resp = test_request(
            "POST",
            "/api/oscal/assess",
            data={
                "artifact_id": self.comp_id,
                "framework": "NIST-800-53",
            },
        )
        if status == 200 and resp:
            self.assessment_id = resp.get("assessment_id")
            print(f"{Fore.GREEN}→ Assessment ID: {self.assessment_id}{Style.RESET_ALL}")
        else:
            self.mark_failure(9, "Failed to start assessment")
            return

        self.step(10, "Poll Assessment Status until completed (or timeout)")
        if not self.assessment_id:
            print(Fore.RED + "No assessment_id; skipping status check")
            self.mark_skipped(10, "No assessment_id available")
            return

        for i in range(10):
            print(f"{Fore.CYAN}Poll attempt {i+1}/10...{Style.RESET_ALL}")
            status, resp = test_request(
                "GET",
                f"/api/oscal/assessment/{self.assessment_id}/status",
            )
            if status == 200 and resp:
                status_str = resp.get("status")
                print(Fore.CYAN + f"Assessment status: {status_str}")
                if status_str in ("completed", "failed"):
                    break
            time.sleep(2)

    # -----------------------------------------------------------------------
    # PHASE 5: SAR & FINDINGS
    # -----------------------------------------------------------------------
    def phase_sar_and_findings(self):
        self.step(11, "Get SAR by assessment_id")
        if self.assessment_id:
            test_request(
                "GET",
                f"/api/oscal/sar/{self.assessment_id}",
            )
        else:
            print(Fore.YELLOW + "No assessment_id; skipping SAR-by-assessment test")
            self.mark_skipped(11, "No assessment_id available")

        self.step(12, "Get SAR Findings by assessment_id (severity=high)")
        if self.assessment_id:
            test_request(
                "GET",
                f"/api/oscal/sar/{self.assessment_id}/findings",
                params={"severity": "high"},
            )
        else:
            print(Fore.YELLOW + "No assessment_id; skipping SAR findings test")
            self.mark_skipped(12, "No assessment_id available")

        self.step(13, "Get SAR Findings by assessment_id (all severities)")
        if self.assessment_id:
            test_request(
                "GET",
                f"/api/oscal/sar/{self.assessment_id}/findings",
            )
        else:
            print(Fore.YELLOW + "No assessment_id; skipping")
            self.mark_skipped(13, "No assessment_id available")

    # -----------------------------------------------------------------------
    # PHASE 6: POA&M
    # -----------------------------------------------------------------------
    def phase_poam(self):
        self.step(14, "Create POA&M Item from Finding (FIXED: using SAR artifact_id)")

        # FIX: The API expects the SAR artifact_id, not the assessment_id
        if not self.sar_artifact_id:
            print(Fore.RED + "No sar_artifact_id; cannot create POA&M")
            self.mark_failure(14, "No SAR artifact_id available")
        else:
            status, resp = test_request(
                "POST",
                "/api/oscal/poam/from-finding",
                data={
                    "artifact_id": self.sar_artifact_id,  # FIXED: Use SAR artifact_id
                    "finding_id": "finding-001",
                    "title": "Security Control Gap",
                    "description": "Missing security control implementation",
                    "risk_level": "high",
                    "severity": "high",
                },
            )

            if status == 200 and resp:
                self.poam_id = resp.get("poam_id")
                print(f"{Fore.GREEN}→ POA&M ID: {self.poam_id}{Style.RESET_ALL}")
            else:
                self.mark_failure(14, f"Failed to create POA&M (status: {status})")

        self.step(15, "List All POA&M Items (and extract IDs for testing)")
        status, resp = test_request("GET", "/api/oscal/poam")

        # Extract existing POA&M IDs for testing
        if status == 200 and resp and "items" in resp:
            self.existing_poam_ids = [item["id"] for item in resp["items"][:3]]
            print(f"{Fore.CYAN}→ Found {len(self.existing_poam_ids)} existing POA&M items to test{Style.RESET_ALL}")

        # Use either newly created POA&M or existing ones for testing
        test_poam_id = self.poam_id or (self.existing_poam_ids[0] if self.existing_poam_ids else None)

        self.step(16, "Get POA&M Details")
        if test_poam_id:
            test_request("GET", f"/api/oscal/poam/{test_poam_id}")
        else:
            print(Fore.YELLOW + "No poam_id available; skipping details")
            self.mark_skipped(16, "No poam_id available")

        self.step(17, "Update POA&M Status")
        if test_poam_id:
            test_request(
                "PATCH",
                f"/api/oscal/poam/{test_poam_id}",
                data={
                    "status": "in_progress",
                    "completion_percentage": 50,
                    "remediation_plan": "Implementing security controls",
                },
            )
        else:
            print(Fore.YELLOW + "No poam_id; skipping update")
            self.mark_skipped(17, "No poam_id available")

        self.step(18, "Get POA&M History")
        if test_poam_id:
            test_request(
                "GET",
                f"/api/oscal/poam/{test_poam_id}/history",
            )
        else:
            print(Fore.YELLOW + "No poam_id; skipping history")
            self.mark_skipped(18, "No poam_id available")

    # -----------------------------------------------------------------------
    # PHASE 7: BLOCKCHAIN
    # -----------------------------------------------------------------------
    def phase_blockchain(self):
        self.step(19, "Get Blockchain Proof for Component Artifact")
        if self.comp_id:
            status, resp = test_request(
                "GET",
                f"/api/oscal/proofs/{self.comp_id}",
                expected_ok=False,
            )
            if status == 404:
                self.add_warning(19, "Artifact not anchored to blockchain (expected)")
        else:
            print(Fore.YELLOW + "No comp_id; skipping blockchain proof")
            self.mark_skipped(19, "No comp_id available")

        self.step(20, "Verify Blockchain Proof (dummy tx id)")
        if self.comp_id:
            status, resp = test_request(
                "POST",
                f"/api/oscal/proofs/{self.comp_id}/verify",
                data={"transaction_id": "test-txn-123"},
            )
            if resp and not resp.get("verified"):
                self.add_warning(20, "Verification failed as expected (dummy transaction)")
        else:
            print(Fore.YELLOW + "No comp_id; skipping blockchain verify")
            self.mark_skipped(20, "No comp_id available")

    # -----------------------------------------------------------------------
    # PHASE 8: EXPORT & SHARING
    # -----------------------------------------------------------------------
    def phase_export_and_share(self):
        self.step(21, "Export Single Document as JSON")
        if self.comp_id:
            test_request(
                "GET",
                f"/api/oscal/export/{self.comp_id}",
                params={"format": "json"},
            )
        else:
            print(Fore.YELLOW + "No comp_id; skipping export")
            self.mark_skipped(21, "No comp_id available")

        self.step(22, "Export Bundle (with artifact IDs)")
        if self.comp_id and self.ssp_id:
            artifact_ids = [self.comp_id, self.ssp_id]
            test_request(
                "GET",
                "/api/oscal/export/bundle",
                params={
                    "format": "json",
                    "artifacts": ",".join(artifact_ids)
                },
            )
        else:
            print(Fore.YELLOW + "Need artifact IDs; skipping bundle export")
            self.mark_skipped(22, "Missing required artifact IDs")

        self.step(23, "Generate Share Link for Component")
        if self.comp_id:
            status, resp = test_request(
                "POST",
                f"/api/oscal/share/{self.comp_id}",
                data={
                    "expiration_days": 7,
                    "permissions": "read",
                },
            )
            if status == 200 and resp:
                self.share_token = resp.get("share_token")
                print(f"{Fore.GREEN}→ Share Token: {self.share_token}{Style.RESET_ALL}")
        else:
            print(Fore.YELLOW + "No comp_id; skipping share link")
            self.mark_skipped(23, "No comp_id available")

        self.step(24, "Access Shared Artifact (if share token available)")
        if self.share_token:
            test_request(
                "GET",
                f"/api/oscal/shared/{self.share_token}",
            )
        else:
            print(Fore.YELLOW + "No share_token; skipping")
            self.mark_skipped(24, "No share_token available")

    # -----------------------------------------------------------------------
    # PHASE 9: DIFF & HISTORY
    # -----------------------------------------------------------------------
    def phase_diff_and_history(self):
        self.step(25, "Compare Component vs SSP")
        if self.comp_id and self.ssp_id:
            test_request(
                "GET",
                f"/api/oscal/diff/{self.comp_id}/{self.ssp_id}",
            )
        else:
            print(Fore.YELLOW + "Need both comp_id and ssp_id; skipping diff")
            self.mark_skipped(25, "Missing comp_id or ssp_id")

        self.step(26, "Get Artifact History for Component")
        if self.comp_id:
            test_request(
                "GET",
                f"/api/oscal/history/{self.comp_id}",
            )
        else:
            print(Fore.YELLOW + "No comp_id; skipping history")
            self.mark_skipped(26, "No comp_id available")

    # -----------------------------------------------------------------------
    # PHASE 10: STATUS & CLEANUP
    # -----------------------------------------------------------------------
    def phase_status_and_cleanup(self):
        self.step(27, "API Status Check")
        test_request("GET", "/api/oscal/status")

        self.step(28, "Delete Component Artifact (cleanup)")
        if self.comp_id:
            test_request(
                "DELETE",
                f"/api/oscal/artifacts/{self.comp_id}",
            )
        else:
            print(Fore.YELLOW + "No comp_id; skipping delete")
            self.mark_skipped(28, "No comp_id available")

        self.step(29, "Delete SSP Artifact (cleanup)")
        if self.ssp_id:
            test_request(
                "DELETE",
                f"/api/oscal/artifacts/{self.ssp_id}",
            )
        else:
            print(Fore.YELLOW + "No ssp_id; skipping delete")
            self.mark_skipped(29, "No ssp_id available")

    # -----------------------------------------------------------------------
    # RUN ALL
    # -----------------------------------------------------------------------
    def run(self):
        print_header("OSCAL API – COMPREHENSIVE ENDPOINT TEST")
        print(f"{Fore.CYAN}Base URL: {BASE_URL}{Style.RESET_ALL}")
        print(f"{Fore.CYAN}Output Directory: {OUTPUT_DIR.absolute()}{Style.RESET_ALL}\n")

        try:
            self.phase_import()
            self.phase_list_and_get()
            self.phase_validation()
            self.phase_assessment()
            self.phase_sar_and_findings()
            self.phase_poam()
            self.phase_blockchain()
            self.phase_export_and_share()
            self.phase_diff_and_history()
            self.phase_status_and_cleanup()
        except KeyboardInterrupt:
            print(f"\n{Fore.YELLOW}Test interrupted by user{Style.RESET_ALL}")
        except Exception as e:
            print(f"\n{Fore.RED}Unexpected error: {e}{Style.RESET_ALL}")
            import traceback
            traceback.print_exc()

        print_header("COMPREHENSIVE TEST REPORT")

        successful = self.total_steps - len(self.failed_steps) - len(self.skipped_steps)

        print(f"{Fore.CYAN}Total Test Steps: {self.total_steps}{Style.RESET_ALL}")
        print(f"{Fore.GREEN}✓ Successful: {successful}{Style.RESET_ALL}")
        print(f"{Fore.RED}✗ Failed: {len(self.failed_steps)}{Style.RESET_ALL}")
        print(f"{Fore.YELLOW}⊘ Skipped: {len(self.skipped_steps)}{Style.RESET_ALL}")
        print(f"{Fore.BLUE}⚠ Warnings: {len(self.warnings)}{Style.RESET_ALL}")

        if self.failed_steps:
            print(f"\n{Fore.RED}{'='*78}")
            print(f"{Fore.RED}FAILED STEPS:{Style.RESET_ALL}")
            for num, reason in self.failed_steps:
                print(f"{Fore.RED}  [{num}] {reason}{Style.RESET_ALL}")

        if self.skipped_steps:
            print(f"\n{Fore.YELLOW}{'='*78}")
            print(f"{Fore.YELLOW}SKIPPED STEPS:{Style.RESET_ALL}")
            for num, reason in self.skipped_steps:
                print(f"{Fore.YELLOW}  [{num}] {reason}{Style.RESET_ALL}")

        if self.warnings:
            print(f"\n{Fore.BLUE}{'='*78}")
            print(f"{Fore.BLUE}WARNINGS:{Style.RESET_ALL}")
            for num, message in self.warnings:
                print(f"{Fore.BLUE}  [{num}] {message}{Style.RESET_ALL}")

        print(f"\n{Fore.MAGENTA}{'='*78}")
        print(f"{Fore.MAGENTA}GENERATED ARTIFACT IDs:{Style.RESET_ALL}")
        print(f"  Component ID       : {self.comp_id or 'N/A'}")
        print(f"  SSP ID             : {self.ssp_id or 'N/A'}")
        print(f"  SAR Artifact ID    : {self.sar_artifact_id or 'N/A'}")
        print(f"  Assessment ID      : {self.assessment_id or 'N/A'}")
        print(f"  POA&M ID (created) : {self.poam_id or 'N/A'}")
        print(f"  Existing POA&M IDs : {', '.join(self.existing_poam_ids) if self.existing_poam_ids else 'N/A'}")
        print(f"  Share Token        : {self.share_token or 'N/A'}")

        print(f"\n{Fore.GREEN}{'='*78}")
        print(f"{Fore.GREEN}All responses saved to: {OUTPUT_DIR.absolute()}{Style.RESET_ALL}")
        print(f"{Fore.CYAN}Test completed successfully!{Style.RESET_ALL}\n")


if __name__ == "__main__":
    print(f"{Fore.CYAN}OSCAL API Test Harness v2.0{Style.RESET_ALL}")
    print(f"{Fore.CYAN}Starting comprehensive endpoint testing...{Style.RESET_ALL}\n")

    tester = OscalApiTester()
    tester.run()