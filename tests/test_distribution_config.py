"""Validate actual merged Tauri settings, not partial overlay files in isolation."""
import copy
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


def merged(base, overlay):
    result = copy.deepcopy(base)
    for key, value in overlay.items():
        result[key] = merged(result[key], value) if isinstance(result.get(key), dict) and isinstance(value, dict) else copy.deepcopy(value)
    return result


class DistributionConfigurationTests(unittest.TestCase):
    def test_windows_overlay_keeps_normal_build_unbundled(self):
        directory = ROOT / 'apps/desktop/src-tauri'
        base = json.loads((directory / 'tauri.conf.json').read_text())
        windows = merged(base, json.loads((directory / 'tauri.windows.conf.json').read_text()))
        self.assertFalse(windows['bundle']['active'])
        installer = merged(windows, json.loads((directory / 'tauri.windows-installer.json').read_text()))
        self.assertTrue(installer['bundle']['active'])
        self.assertEqual(installer['bundle']['windows']['nsis']['installMode'], 'currentUser')
        self.assertEqual(installer['bundle']['windows']['webviewInstallMode']['type'], 'skip')
        self.assertIn('systempulse-mcp.exe', installer['bundle']['resources'].values())
        try:
            import jsonschema
        except ImportError:
            self.skipTest('jsonschema not installed; structural checks passed')
        schema_path = ROOT / 'apps/desktop/node_modules/@tauri-apps/cli/config.schema.json'
        if not schema_path.exists():
            self.skipTest('Tauri CLI schema not installed; structural checks passed')
        validator = jsonschema.Draft7Validator(json.loads(schema_path.read_text()))
        for config in [base, windows, installer]:
            errors = [error.message for error in validator.iter_errors(config)]
            self.assertEqual(errors, [])


if __name__ == '__main__':
    unittest.main()
