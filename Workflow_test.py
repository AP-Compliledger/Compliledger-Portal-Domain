#!/usr/bin/env python3
"""
RMF Engine E2E Test Script
Tests all RMF endpoints in the correct workflow order

Usage:
    python3 rmf_e2e_test.py [--base-url URL]
"""

import argparse
import json
import sys
import time
from datetime import datetime
from typing import Optional, Tuple

import requests

# Colors for terminal output
class Colors:
    GREEN = "\033[92m"
    RED = "\033[91m"
    YELLOW = "\033[93m"
    BLUE = "\033[94m"
    CYAN = "\033[96m"
    RESET = "\033[0m"
    BOLD = "\033[1m"


class RMFTestSuite:
    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        self.system_id: Optional[str] = None
        self.results = []
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})

    def request(self, method: str, endpoint: str, data: dict = None, params: dict = None) -> Tuple[int, dict]:
        """Make HTTP request and return status code and response data."""
        url = f"{self.base_url}{endpoint}"
        try:
            if method == "GET":
                resp = self.session.get(url, params=params, timeout=120)
            elif method == "POST":
                resp = self.session.post(url, json=data, params=params, timeout=120)
            elif method == "PUT":
                resp = self.session.put(url, json=data, params=params, timeout=120)
            elif method == "DELETE":
                resp = self.session.delete(url, params=params, timeout=120)
            else:
                return 0, {"error": f"Unknown method: {method}"}

            try:
                return resp.status_code, resp.json()
            except:
                return resp.status_code, {"raw": resp.text[:500]}
        except requests.exceptions.RequestException as e:
            return 0, {"error": str(e)}

    def log(self, message: str, level: str = "INFO"):
        """Log message with color."""
        colors = {
            "INFO": Colors.CYAN,
            "PASS": Colors.GREEN,
            "FAIL": Colors.RED,
            "WARN": Colors.YELLOW,
            "TEST": Colors.BLUE,
        }
        color = colors.get(level, Colors.RESET)
        print(f"{color}[{level}]{Colors.RESET} {message}")

    def add_result(self, test_name: str, passed: bool, details: str = "", data: dict = None):
        """Record test result."""
        self.results.append({
            "test": test_name,
            "passed": passed,
            "details": details,
            "timestamp": datetime.now().isoformat(),
        })
        status = f"{Colors.GREEN}[PASS]{Colors.RESET}" if passed else f"{Colors.RED}[FAIL]{Colors.RESET}"
        print(f"  {status} {test_name}")
        if details:
            print(f"        {details}")
        if not passed and data:
            print(f"        Response: {json.dumps(data)[:200]}")

    # =========================================================================
    # HEALTH CHECK
    # =========================================================================
    def test_health(self) -> bool:
        self.log("Testing health endpoint...", "TEST")
        # Backend uses "/" for health check, not "/health"
        status, data = self.request("GET", "/")
        if status == 200:
            self.add_result("Health Check", True, f"Status: {data.get('status', 'ok')}")
            return True
        self.add_result("Health Check", False, f"HTTP {status}", data)
        return False

    # =========================================================================
    # SYSTEM CRUD
    # =========================================================================
    def test_create_system(self) -> bool:
        self.log("Testing create system...", "TEST")
        payload = {
            "name": f"E2E Test System {datetime.now().strftime('%H%M%S')}",
            "owner_name": "E2E Test Runner",
            "description": "Automated E2E test system"
        }
        status, data = self.request("POST", "/api/v1/rmf/systems/", payload)
        if status == 200 and data.get("system_id"):
            self.system_id = data["system_id"]
            self.add_result("Create System", True, f"ID: {self.system_id[:20]}...")
            return True
        self.add_result("Create System", False, f"HTTP {status}", data)
        return False

    def test_list_systems(self) -> bool:
        self.log("Testing list systems...", "TEST")
        status, data = self.request("GET", "/api/v1/rmf/systems/")
        if status == 200:
            count = len(data.get("systems", []))
            self.add_result("List Systems", True, f"Total: {count} systems")
            return True
        self.add_result("List Systems", False, f"HTTP {status}", data)
        return False

    def test_get_system(self) -> bool:
        self.log("Testing get system details...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/systems/{self.system_id}")
        if status == 200:
            state = data.get("current_state", "unknown")
            self.add_result("Get System Details", True, f"State: {state}")
            return True
        self.add_result("Get System Details", False, f"HTTP {status}", data)
        return False

    # =========================================================================
    # CATEGORIZATION
    # =========================================================================
    def test_submit_categorization(self) -> bool:
        self.log("Testing submit categorization...", "TEST")
        payload = {
            "confidentiality": "moderate",
            "integrity": "high",
            "availability": "moderate",
            "information_types": ["PII", "Financial"],
            "privacy_applicable": True,
            "pia_required": True,
            "rationale": "System processes PII and financial data requiring high integrity controls"
        }
        status, data = self.request("POST", f"/api/v1/rmf/systems/{self.system_id}/categorization", payload)
        if status == 200 and data.get("status") == "pending_approval":
            self.add_result("Submit Categorization", True, f"Impact: {data.get('overall_impact_level')}")
            return True
        self.add_result("Submit Categorization", False, f"HTTP {status}", data)
        return False

    def test_get_categorization(self) -> bool:
        self.log("Testing get categorization...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/systems/{self.system_id}/categorization")
        if status == 200:
            locked = data.get("is_locked", False)
            self.add_result("Get Categorization", True, f"Locked: {locked}")
            return True
        self.add_result("Get Categorization", False, f"HTTP {status}", data)
        return False

    def test_lock_categorization(self) -> bool:
        self.log("Testing lock categorization (GATE 1)...", "TEST")
        payload = {
            "user_id": "e2e-test-001",
            "user_name": "E2E Test Administrator",
            "notes": "Approved during automated E2E testing"
        }
        status, data = self.request("PUT", f"/api/v1/rmf/systems/{self.system_id}/categorization/lock", payload)
        if status == 200 and data.get("gate_passed") == "categorization":
            baseline = data.get("recommended_baseline", "UNKNOWN")
            self.add_result("Lock Categorization (GATE)", True, f"🔒 Baseline: {baseline}")
            return True
        self.add_result("Lock Categorization (GATE)", False, f"HTTP {status}", data)
        return False

    # =========================================================================
    # BASELINE SELECTION
    # =========================================================================
    def test_preview_baselines(self) -> bool:
        self.log("Testing preview baselines...", "TEST")
        status, data = self.request("GET", "/api/v1/rmf/baselines/preview")
        if status == 200 and "baselines" in data:
            baselines = list(data["baselines"].keys())
            self.add_result("Preview Baselines", True, f"Available: {baselines}")
            return True
        self.add_result("Preview Baselines", False, f"HTTP {status}", data)
        return False

    def test_select_baseline(self) -> bool:
        self.log("Testing select baseline...", "TEST")
        payload = {
            "baseline": "HIGH",
            "justification": "System processes high-impact data requiring maximum controls per FIPS 199",
            "tailoring_notes": "No tailoring required for initial implementation"
        }
        status, data = self.request("POST", f"/api/v1/rmf/systems/{self.system_id}/baseline", payload)
        if status == 200 and data.get("baseline") == "HIGH":
            controls = data.get("control_count", 0)
            self.add_result("Select Baseline", True, f"HIGH ({controls} controls)")
            return True
        self.add_result("Select Baseline", False, f"HTTP {status}", data)
        return False

    def test_get_baseline(self) -> bool:
        self.log("Testing get baseline...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/systems/{self.system_id}/baseline")
        if status == 200 and data.get("baseline"):
            locked = data.get("is_locked", False)
            self.add_result("Get Baseline", True, f"Baseline: {data.get('baseline')}, Locked: {locked}")
            return True
        self.add_result("Get Baseline", False, f"HTTP {status}", data)
        return False

    def test_lock_baseline(self) -> bool:
        self.log("Testing lock baseline (GATE 2)...", "TEST")
        payload = {
            "user_id": "e2e-test-001",
            "user_name": "E2E Test Administrator",
            "notes": "Baseline approved for implementation"
        }
        status, data = self.request("PUT", f"/api/v1/rmf/systems/{self.system_id}/baseline/lock", payload)
        if status == 200 and data.get("gate_passed") == "baseline":
            controls = data.get("control_count", 0)
            self.add_result("Lock Baseline (GATE)", True, f"🔒 {controls} controls locked")
            return True
        self.add_result("Lock Baseline (GATE)", False, f"HTTP {status}", data)
        return False

    # =========================================================================
    # WORKFLOW STATUS
    # =========================================================================
    def test_get_workflow(self) -> bool:
        self.log("Testing get workflow status...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/systems/{self.system_id}/workflow")
        if status == 200:
            progress = data.get("progress_percentage", 0)
            phase = data.get("current_phase", data.get("current_state", "UNKNOWN"))
            self.add_result("Get Workflow Status", True, f"Progress: {progress}% - Phase: {phase}")
            return True
        self.add_result("Get Workflow Status", False, f"HTTP {status}", data)
        return False

    def test_get_gates(self) -> bool:
        self.log("Testing get gates status...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/systems/{self.system_id}/gates")
        if status == 200:
            gates = data.get("gates", {})
            passed = sum(1 for g in gates.values() if isinstance(g, dict) and g.get("passed"))
            self.add_result("Get Gates Status", True, f"Gates passed: {passed}/3")
            return True
        self.add_result("Get Gates Status", False, f"HTTP {status}", data)
        return False

    def test_get_transitions(self) -> bool:
        self.log("Testing get transition history...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/systems/{self.system_id}/transitions")
        if status == 200:
            count = len(data.get("transitions", []))
            self.add_result("Get Transitions", True, f"Total transitions: {count}")
            return True
        self.add_result("Get Transitions", False, f"HTTP {status}", data)
        return False

    # =========================================================================
    # AGENTS
    # =========================================================================
    def test_get_agent_types(self) -> bool:
        self.log("Testing get agent types...", "TEST")
        status, data = self.request("GET", "/api/v1/rmf/agents/types")
        if status == 200:
            types = data.get("agent_types", [])
            self.add_result("Get Agent Types", True, f"Types: {len(types)}")
            return True
        self.add_result("Get Agent Types", False, f"HTTP {status}", data)
        return False

    def test_get_pending_agents(self) -> bool:
        self.log("Testing get pending agents...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/agents/systems/{self.system_id}/pending")
        if status == 200:
            pending = data.get("pending_agents", [])
            self.add_result("Get Pending Agents", True, f"Pending: {len(pending)}")
            return True
        self.add_result("Get Pending Agents", False, f"HTTP {status}", data)
        return False

    def test_get_readiness(self) -> bool:
        self.log("Testing get workflow readiness...", "TEST")
        status, data = self.request("GET", f"/api/v1/rmf/agents/systems/{self.system_id}/readiness")
        if status == 200:
            ready = data.get("ready", False)
            blockers = len(data.get("blockers", []))
            self.add_result("Get Readiness", True, f"Ready: {ready}, Blockers: {blockers}")
            return True
        self.add_result("Get Readiness", False, f"HTTP {status}", data)
        return False

    # =========================================================================
    # RUN ALL TESTS
    # =========================================================================
    def run_all(self):
        """Run all tests in workflow order."""
        print(f"\n{Colors.BOLD}{'='*70}")
        print(f"  RMF ENGINE E2E TEST SUITE")
        print(f"  Target: {self.base_url}")
        print(f"  Started: {datetime.now().isoformat()}")
        print(f"{'='*70}{Colors.RESET}\n")

        # Health Check
        print(f"\n{Colors.BOLD}==> [1] HEALTH CHECK{Colors.RESET}")
        self.test_health()

        # System CRUD
        print(f"\n{Colors.BOLD}==> [2] SYSTEM CREATION{Colors.RESET}")
        if not self.test_create_system():
            print(f"{Colors.RED}FATAL: Cannot continue without system_id{Colors.RESET}")
            self.print_summary()
            return False

        print(f"\n{Colors.BOLD}==> [3] SYSTEM LISTING{Colors.RESET}")
        self.test_list_systems()

        print(f"\n{Colors.BOLD}==> [4] SYSTEM DETAILS{Colors.RESET}")
        self.test_get_system()

        # Categorization
        print(f"\n{Colors.BOLD}==> [5] SUBMIT CATEGORIZATION{Colors.RESET}")
        self.test_submit_categorization()

        print(f"\n{Colors.BOLD}==> [6] GET CATEGORIZATION{Colors.RESET}")
        self.test_get_categorization()

        print(f"\n{Colors.BOLD}==> [7] LOCK CATEGORIZATION (GATE 1){Colors.RESET}")
        cat_locked = self.test_lock_categorization()

        # Baseline Selection
        print(f"\n{Colors.BOLD}==> [8] PREVIEW BASELINES{Colors.RESET}")
        self.test_preview_baselines()

        print(f"\n{Colors.BOLD}==> [9] SELECT BASELINE{Colors.RESET}")
        if cat_locked:
            self.test_select_baseline()
        else:
            self.add_result("Select Baseline", False, "Skipped - categorization not locked")

        print(f"\n{Colors.BOLD}==> [10] GET BASELINE{Colors.RESET}")
        if cat_locked:
            self.test_get_baseline()
        else:
            self.add_result("Get Baseline", False, "Skipped - no baseline selected")

        print(f"\n{Colors.BOLD}==> [11] LOCK BASELINE (GATE 2){Colors.RESET}")
        if cat_locked:
            self.test_lock_baseline()
        else:
            self.add_result("Lock Baseline (GATE)", False, "Skipped - categorization not locked")

        # Workflow Status
        print(f"\n{Colors.BOLD}==> [12] WORKFLOW STATUS{Colors.RESET}")
        self.test_get_workflow()

        print(f"\n{Colors.BOLD}==> [13] GATES STATUS{Colors.RESET}")
        self.test_get_gates()

        print(f"\n{Colors.BOLD}==> [14] TRANSITION HISTORY{Colors.RESET}")
        self.test_get_transitions()

        # Agents
        print(f"\n{Colors.BOLD}==> [15] AGENT TYPES{Colors.RESET}")
        self.test_get_agent_types()

        print(f"\n{Colors.BOLD}==> [16] PENDING AGENTS{Colors.RESET}")
        self.test_get_pending_agents()

        print(f"\n{Colors.BOLD}==> [17] WORKFLOW READINESS{Colors.RESET}")
        self.test_get_readiness()

        self.print_summary()
        return all(r["passed"] for r in self.results)

    def print_summary(self):
        """Print test summary."""
        passed = sum(1 for r in self.results if r["passed"])
        failed = len(self.results) - passed
        rate = (passed / len(self.results) * 100) if self.results else 0

        print(f"\n{Colors.BOLD}{'='*70}")
        print(f"  TEST SUMMARY")
        print(f"{'='*70}{Colors.RESET}")
        print(f"  Total Tests:  {len(self.results)}")
        print(f"  {Colors.GREEN}Passed:{Colors.RESET}       {passed}")
        print(f"  {Colors.RED}Failed:{Colors.RESET}       {failed}")
        print(f"  Success Rate: {rate:.1f}%")

        if self.system_id:
            print(f"\n  System ID: {self.system_id}")

        if failed == 0:
            print(f"\n{Colors.GREEN}{Colors.BOLD}  ✅ ALL TESTS PASSED!{Colors.RESET}")
        else:
            print(f"\n{Colors.RED}{Colors.BOLD}  ❌ SOME TESTS FAILED{Colors.RESET}")
            print(f"\n  Failed tests:")
            for r in self.results:
                if not r["passed"]:
                    print(f"    - {r['test']}: {r['details']}")

        print(f"\n{'='*70}\n")


def main():
    parser = argparse.ArgumentParser(description="RMF Engine E2E Test Suite")
    parser.add_argument(
        "--base-url",
        default="https://rmf-backend-production.up.railway.app",
        help="Base URL of the RMF API"
    )
    args = parser.parse_args()

    suite = RMFTestSuite(args.base_url)
    success = suite.run_all()
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()