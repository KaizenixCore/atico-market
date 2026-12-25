"""Verify what is sent to DNS providers without writing any real records."""
import contextlib
import importlib.util
import io
import json
import os
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("domain_dns", "deploy/domain-dns.py")
dns = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dns)


class WizardDNS(unittest.TestCase):
    def test_pre_authorized_pair(self):
        for provider, setting in [("Cloudflare", "ATICO_CF_API_TOKEN"), ("ArvanCloud", "ATICO_ARVAN_API_KEY")]:
            with self.subTest(provider=provider):
                self.exercise_provider(provider, setting)

    def test_missing_subdomains_fall_back_to_connected_ancestor(self):
        names = ["shop.example.org", "panel.example.org"]
        with patch.object(dns, "resolves", side_effect=lambda name: name == "example.org"), \
             patch.object(dns, "authority", return_value=("ArvanCloud", "example.org")), \
             patch.object(dns, "api", side_effect=AssertionError("No API call expected")), \
             patch.dict(os.environ, {"ATICO_ORIGIN_IP": "8.8.8.8"}, clear=True):
            reply = self.wizard_call({"names": names})
        self.assertEqual(reply["names"], names)
        self.assertEqual(reply["fallback"], "example.org")
        self.assertFalse(reply["hasKey"])
        self.assertNotIn("submitted", reply)

    def test_unsupported_provider_still_falls_back_to_ancestor(self):
        names = ["shop.example.org"]
        with patch.object(dns, "resolves", side_effect=lambda name: name == "example.org"), \
             patch.object(dns, "authority", side_effect=ValueError("unsupported")), \
             patch.dict(os.environ, {}, clear=True):
            reply = self.wizard_call({"names": names})
        self.assertEqual(reply["fallback"], "example.org")

    def test_connected_storefront_keeps_host_for_missing_panel(self):
        names = ["shop.example.org", "panel.example.org"]
        with patch.object(dns, "resolves", side_effect=lambda name: name == "shop.example.org"), \
             patch.object(dns, "authority", return_value=("Cloudflare", "example.org")), \
             patch.dict(os.environ, {}, clear=True):
            reply = self.wizard_call({"names": names})
        self.assertEqual(reply["fallback"], "shop.example.org")

    def test_missing_subdomains_without_ancestor_keep_key_request(self):
        names = ["shop.example.org", "panel.example.org"]
        with patch.object(dns, "resolves", return_value=False), \
             patch.object(dns, "authority", return_value=("Cloudflare", "example.org")), \
             patch.dict(os.environ, {}, clear=True):
            reply = self.wizard_call({"names": names})
        self.assertEqual(reply["names"], names)
        self.assertEqual(reply["name"], "shop.example.org")
        self.assertEqual(reply["provider"], "Cloudflare")
        self.assertNotIn("fallback", reply)

    def wizard_call(self, request):
        with patch("sys.stdin", io.StringIO(json.dumps(request))), contextlib.redirect_stdout(io.StringIO()) as out:
            dns.wizard()
            return json.loads(out.getvalue())

    def exercise_provider(self, provider, setting):
        names = ["shop.example.org", "panel.example.org"]
        writes = []

        def exchange(url, token, body=None):
            if body is not None:
                writes.append(body)
                return {"result": {"id": "record"}, "data": {"id": "record"}}
            if "/zones?" in url:
                return {"result": [{"id": "zone", "name": "example.org"}]}
            return {"result": [], "data": [], "meta": {"last_page": 1}}

        with patch.object(dns, "resolves", return_value=False), \
             patch.object(dns, "authority", return_value=(provider, "example.org")), \
             patch.object(dns, "api", side_effect=exchange), \
             patch.dict(os.environ, {setting: "test-key", "ATICO_ORIGIN_IP": "8.8.8.8"}, clear=True):
            def call(request):
                with patch("sys.stdin", io.StringIO(json.dumps(request))), contextlib.redirect_stdout(io.StringIO()) as out:
                    dns.wizard()
                    return json.loads(out.getvalue())

            self.assertEqual(call({"names": names})["submitted"], names)
            self.assertEqual([r["name"] for r in writes], names if provider == "Cloudflare" else ["shop", "panel"])
            self.assertEqual(call({"mode": "status", "names": names}), {"pending": names[0]})
            self.assertEqual(len(writes), 2)
            with patch.object(dns, "resolves", return_value=True):
                self.assertEqual(call({"names": names}), {})
                self.assertEqual(len(writes), 2)
            with patch.dict(os.environ, {}, clear=True):
                self.assertEqual(call({"names": names})["names"], names)
                self.assertEqual(len(writes), 2)


if __name__ == "__main__":
    unittest.main()
