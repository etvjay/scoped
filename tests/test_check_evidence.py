import unittest
from pathlib import Path

from scripts.check_evidence import validate

ROOT = Path(__file__).resolve().parents[1]
CHECK = dict(
    id="c1", claim="fixture", procedure="fixture command", revision="fixture revision",
    checked_at="2026-12-06T12:00:00Z", expected="ok", observed="ok",
    status="passed", artifact="evidence/README.md",
)
DEPLOYMENT = dict(
    id="d1", network="fixture testnet", chain_id="11155111",
    address="0x" + "1" * 40, transaction_id="0x" + "2" * 64,
    block="1", proof="evidence/README.md", check_id="c1",
)


class EvidenceTests(unittest.TestCase):
    def test_empty_ledger_is_valid(self):
        self.assertEqual(validate({"checks": [], "deployments": []}, ROOT), [])

    def test_complete_shape_passes_not_chain_verification(self):
        self.assertEqual(validate({"checks": [CHECK], "deployments": [DEPLOYMENT]}, ROOT), [])

    def test_deployment_requires_address_tx_and_passed_check(self):
        invalid = dict(DEPLOYMENT, address="TBD", transaction_id="", check_id="missing")
        errors = validate({"checks": [CHECK], "deployments": [invalid]}, ROOT)
        self.assertEqual(len(errors), 3)

    def test_no_missing_or_out_of_workspace_artifact(self):
        for artifact in ("evidence/missing.log", "../agentic", "/etc/passwd"):
            with self.subTest(artifact=artifact):
                self.assertTrue(validate({"checks": [dict(CHECK, artifact=artifact)], "deployments": []}, ROOT))

    def test_reject_duplicate_check_and_non_utc_time(self):
        errors = validate({"checks": [CHECK, dict(CHECK, checked_at="2026-12-06T12:00:00")], "deployments": []}, ROOT)
        self.assertEqual(len(errors), 2)

    def test_simulated_check_does_not_prove_deployment(self):
        errors = validate({"checks": [dict(CHECK, status="simulated")], "deployments": [DEPLOYMENT]}, ROOT)
        self.assertTrue(errors)

    def test_malformed_data_returns_errors(self):
        for data in ([], {"checks": [False], "deployments": []}, {"checks": [], "deployments": {}}):
            self.assertTrue(validate(data, ROOT))
