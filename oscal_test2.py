#!/usr/bin/env python3
"""
CompliLedger OSCAL Portal Integration Test Suite
------------------------------------------------
Tests OSCAL-related endpoints in a proper functional sequence and prints a clean,
phase/step formatted report with timings and details.

What it covers (OSCAL-only + a couple control endpoints that depend on assessment):
  - /api/oscal/status
  - /api/oscal/artifacts
  - /api/oscal/import
  - /api/oscal/validate
  - /api/oscal/assess          (requires an artifact_id; uses imported artifact by default)
  - /api/oscal/assessment/{id}/status
  - /api/oscal/sar/{id}
  - /api/oscal/sar/{id}/findings
  - /api/oscal/poam
  - /api/oscal/export/{artifact_id}
  - /api/oscal/share/{artifact_id}
  - /api/oscal/history/{artifact_id}
  - /api/controls/catalog/summary
  - /api/controls/evaluate/{assessment_id}
  - /api/controls/gap-analysis/{assessment_id}

Usage:
  python3 oscal_integration_test.py

Env:
  BASE_URL (default: https://poc-production-41b7.up.railway.app)

Notes:
  - This script avoids non-OSCAL artifact upload endpoints by importing a component-definition
    into OSCAL (which returns an artifact_id) and then using that artifact for assess/export/share/history.
"""

from __future__ import annotations

import os
import json
import time
import uuid
from datetime import datetime
from typing import Any, Dict, Optional, Tuple

import requests


BASE_URL = os.getenv("BASE_URL") or "https://pocoscal-production.up.railway.app"
DEFAULT_TIMEOUT = 60


# ----------------------------- Pretty printing ----------------------------- #

class C:
    G = "\033[92m"   # green
    R = "\033[91m"   # red
    Y = "\033[93m"   # yellow
    C = "\033[96m"   # cyan
    M = "\033[95m"   # magenta
    W = "\033[97m"   # white
    Z = "\033[0m"    # reset


def jshort(obj: Any, max_chars: int = 280) -> str:
    try:
        s = json.dumps(obj, ensure_ascii=False)
    except Exception:
        s = str(obj)
    if len(s) <= max_chars:
        return s
    return s[: max_chars - 3] + "..."


def safe_get(d: Any, *path: str, default=None):
    cur = d
    for p in path:
        if not isinstance(cur, dict):
            return default
        cur = cur.get(p)
    return cur if cur is not None else default


# ----------------------------- HTTP helper ----------------------------- #

def api_request(
    method: str,
    endpoint: str,
    *,
    params: Optional[Dict[str, Any]] = None,
    json_body: Optional[Dict[str, Any]] = None,
    timeout: int = DEFAULT_TIMEOUT,
) -> Tuple[int, Any]:
    url = f"{BASE_URL}{endpoint}"
    try:
        resp = requests.request(method, url, params=params, json=json_body, timeout=timeout)
        try:
            data = resp.json()
        except Exception:
            data = {"text": resp.text}
        return resp.status_code, data
    except Exception as e:
        return 500, {"error": str(e)}


# ----------------------------- Test runner ----------------------------- #

class OscalIntegrationTest:
    def __init__(self) -> None:
        self.stats = {
            "total": 0,
            "passed": 0,
            "failed": 0,
            "start": time.time(),
        }
        self.oscal_artifact_id: Optional[str] = None
        self.assessment_id: Optional[str] = None
        self.last_import_title: Optional[str] = None

    def header(self) -> None:
        print(f"{C.M}{'='*80}{C.Z}")
        print(f"{C.M}🧪 CompliLedger OSCAL Integration Test Suite{C.Z}")
        print(f"{C.M}{'='*80}{C.Z}")
        print(f"{C.C}Base URL:{C.Z} {BASE_URL}")
        print(f"{C.C}Started:{C.Z} {datetime.now().isoformat(timespec='seconds')}")
        print()

    def step(
        self,
        phase: str,
        idx: int,
        total: int,
        name: str,
        fn,
        *,
        expect_2xx: bool = True,
        allow_statuses: Optional[set[int]] = None,
    ) -> Tuple[bool, Tuple[int, Any]]:
        self.stats["total"] += 1
        t0 = time.time()
        status, data = fn()
        dt = time.time() - t0

        ok = False
        if allow_statuses is not None:
            ok = status in allow_statuses
        elif expect_2xx:
            ok = 200 <= status < 300
        else:
            ok = not (200 <= status < 300)

        if ok:
            self.stats["passed"] += 1
            mark = f"{C.G}✓ PASS{C.Z}"
        else:
            self.stats["failed"] += 1
            mark = f"{C.R}✗ FAIL{C.Z}"

        print(f"{C.M}[{phase}]{C.Z} [{idx}/{total}] {name:45} {mark} ({dt:.1f}s)")
        print(f"      {C.Y}HTTP{C.Z}: {status}")
        # Print compact details
        if isinstance(data, dict):
            # Show common keys if present, else brief json
            keys_of_interest = [
                "artifact_id", "assessment_id", "share_url", "share_token",
                "status", "message", "error", "detail"
            ]
            found = {k: data.get(k) for k in keys_of_interest if k in data}
            if found:
                for k, v in found.items():
                    print(f"      {C.C}{k}{C.Z}: {v}")
            else:
                print(f"      {C.C}resp{C.Z}: {jshort(data)}")
        else:
            print(f"      {C.C}resp{C.Z}: {jshort(data)}")

        return ok, (status, data)

    def summary(self) -> int:
        dur = time.time() - self.stats["start"]
        total = self.stats["total"]
        passed = self.stats["passed"]
        failed = self.stats["failed"]
        rate = (passed / total * 100.0) if total else 0.0

        print()
        print(f"{C.C}{'='*80}{C.Z}")
        print(f"{C.C}SUMMARY{C.Z}")
        print(f"{C.C}{'='*80}{C.Z}")
        print(f"Total: {total} | {C.G}Passed: {passed}{C.Z} | {C.R}Failed: {failed}{C.Z} | Success: {rate:.1f}%")
        print(f"Duration: {dur:.1f}s")
        if self.oscal_artifact_id:
            print(f"OSCAL Artifact ID used: {self.oscal_artifact_id}")
        if self.assessment_id:
            print(f"Assessment ID: {self.assessment_id}")

        # Non-zero exit if anything failed
        return 0 if failed == 0 else 1

    # ----------------------------- OSCAL flow ----------------------------- #

    def run(self) -> int:
        self.header()

        # Phase A: Health + discovery
        print(f"{C.M}[PHASE A: HEALTH & DISCOVERY]{C.Z}")
        self.step("A", 1, 2, "Check OSCAL API health", lambda: api_request("GET", "/api/oscal/status"))
        self.step("A", 2, 2, "List OSCAL artifacts", lambda: api_request("GET", "/api/oscal/artifacts"))
        print()

        # Phase B: Validate + import a component-definition (creates an artifact_id we can use)
        print(f"{C.M}[PHASE B: VALIDATE & IMPORT]{C.Z}")
        test_uuid = str(uuid.uuid4())
        title = f"OSCAL Integration Test Artifact {test_uuid[:8]}"
        self.last_import_title = title

        component_def = {
            "component-definition": {
                "uuid": test_uuid,
                "metadata": {
                    "title": title,
                    "version": "1.0",
                    "oscal-version": "1.0.0"
                },
                "components": [{
                    "uuid": str(uuid.uuid4()),
                    "type": "software",
                    "title": "Integration Test Component",
                    "description": "Created by oscal_integration_test.py"
                }]
            }
        }

        # Validate a minimal structure (your backend may accept or require more)
        self.step(
            "B", 1, 2, "Validate OSCAL component-definition (smoke)",
            lambda: api_request("POST", "/api/oscal/validate", json_body={
                "oscal_json": component_def,
                "model_type": "component-definition"
            })
        )

        ok, (_, data) = self.step(
            "B", 2, 2, "Import component-definition (create artifact)",
            lambda: api_request("POST", "/api/oscal/import", json_body={
                "oscal_json": component_def,
                "artifact_type": "component-definition",
                "title": title
            })
        )
        if ok:
            self.oscal_artifact_id = safe_get(data, "artifact_id")

        print()

        # Phase C: Export/share/history on that artifact
        print(f"{C.M}[PHASE C: ARTIFACT OPERATIONS]{C.Z}")
        if not self.oscal_artifact_id:
            # Still run the endpoints that don't require IDs
            self.step("C", 1, 4, "List POA&M items", lambda: api_request("GET", "/api/oscal/poam"))
            self.step("C", 2, 4, "List OSCAL artifacts (again)", lambda: api_request("GET", "/api/oscal/artifacts"))
            self.step("C", 3, 4, "Check OSCAL API health (again)", lambda: api_request("GET", "/api/oscal/status"))
            # Expected failure example for history without ID (skip calling invalid path)
            print(f"      {C.Y}⚠ Skipping export/share/history because import did not return artifact_id.{C.Z}")
            print()
        else:
            self.step(
                "C", 1, 4, "Export OSCAL artifact (json)",
                lambda: api_request("GET", f"/api/oscal/export/{self.oscal_artifact_id}", params={"format": "json"})
            )
            self.step(
                "C", 2, 4, "Generate share link (read_only, 24h)",
                lambda: api_request("POST", f"/api/oscal/share/{self.oscal_artifact_id}",
                                    params={"expiry_hours": 24, "access_level": "read_only"})
            )
            self.step(
                "C", 3, 4, "Get artifact history",
                lambda: api_request("GET", f"/api/oscal/history/{self.oscal_artifact_id}")
            )
            self.step("C", 4, 4, "List POA&M items", lambda: api_request("GET", "/api/oscal/poam"))
            print()

        # Phase D: Assessment flow (requires artifact_id)
        print(f"{C.M}[PHASE D: ASSESSMENT FLOW]{C.Z}")
        if not self.oscal_artifact_id:
            print(f"      {C.Y}⚠ Skipping assessment flow: no artifact_id available.{C.Z}")
            print()
        else:
            ok, (_, data) = self.step(
                "D", 1, 6, "Run assessment (NIST-800-53)",
                lambda: api_request("POST", "/api/oscal/assess", json_body={
                    "artifact_id": self.oscal_artifact_id,
                    "framework": "NIST-800-53"
                })
            )
            if ok:
                self.assessment_id = safe_get(data, "assessment_id")

            if self.assessment_id:
                self.step(
                    "D", 2, 6, "Check assessment status",
                    lambda: api_request("GET", f"/api/oscal/assessment/{self.assessment_id}/status")
                )
                self.step(
                    "D", 3, 6, "Get SAR",
                    lambda: api_request("GET", f"/api/oscal/sar/{self.assessment_id}")
                )
                self.step(
                    "D", 4, 6, "Get high-severity findings",
                    lambda: api_request("GET", f"/api/oscal/sar/{self.assessment_id}/findings", params={"severity": "high"})
                )
            else:
                print(f"      {C.Y}⚠ Assessment did not return assessment_id; skipping status/SAR/findings.{C.Z}")

            # These 2 are “controls” endpoints but logically follow assessment creation
            self.step("D", 5, 6, "Get FedRAMP control catalog summary",
                      lambda: api_request("GET", "/api/controls/catalog/summary"))

            if self.assessment_id:
                self.step(
                    "D", 6, 6, "Get gap analysis",
                    lambda: api_request("GET", f"/api/controls/gap-analysis/{self.assessment_id}")
                )
            else:
                print(f"      {C.Y}⚠ Skipping gap analysis: no assessment_id.{C.Z}")

            print()

        # Phase E: Control evaluation (depends on assessment_id)
        print(f"{C.M}[PHASE E: CONTROL EVALUATION]{C.Z}")
        if not self.assessment_id:
            print(f"      {C.Y}⚠ Skipping control evaluation: no assessment_id available.{C.Z}")
            print()
        else:
            self.step(
                "E", 1, 1, "Run control evaluation (baseline=MODERATE)",
                lambda: api_request("POST", f"/api/controls/evaluate/{self.assessment_id}", params={"baseline": "MODERATE"})
            )
            print()

        return self.summary()


def main() -> None:
    runner = OscalIntegrationTest()
    raise SystemExit(runner.run())


if __name__ == "__main__":
    main()
