"""Validate actual merged Tauri settings, not partial overlay files in isolation."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('installer', ROOT / 'scripts/build-installer.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


def merged(base, overlay):
    result = copy.deepcopy(base)
    for key, value in overlay.items():
        result[key] = merged(result[key], value) if isinstance(result.get(key), dict) and isinstance(value, dict) else copy.deepcopy(value)
    return result


class DistributionConfigurationTests(unittest.TestCase):
    def test_each_installer_is_simple_and_ships_the_mcp_server_beside_the_app(self):
        base = json.loads((ROOT / 'apps/desktop/src-tauri/tauri.conf.json').read_text())
        self.assertFalse(base['bundle']['active'])
        configs = {name: merged(base, installer.bundle_config(name)) for name in installer.PACKAGES}
        self.assertIn('/usr/bin/systempulse-mcp', configs['linux']['bundle']['linux']['deb']['files'])
        self.assertIn('MacOS/systempulse-mcp', configs['darwin']['bundle']['macOS']['files'])
        windows = configs['win32']['bundle']
        self.assertIn('systempulse-mcp.exe', windows['resources'].values())
        self.assertEqual(windows['windows']['nsis']['installMode'], 'currentUser')
        self.assertNotEqual(windows['windows']['webviewInstallMode']['type'], 'skip')
        for config in configs.values():
            for name in ['LICENSE.txt', 'THIRD-PARTY-LICENSES.txt']:
                self.assertIn(name, config['bundle']['resources'].values())
        try:
            import jsonschema
        except ImportError:
            self.skipTest('jsonschema not installed; structural checks passed')
        schema_path = ROOT / 'apps/desktop/node_modules/@tauri-apps/cli/config.schema.json'
        if not schema_path.exists():
            self.skipTest('Tauri CLI schema not installed; structural checks passed')
        validator = jsonschema.Draft7Validator(json.loads(schema_path.read_text()))
        for config in [base, *configs.values()]:
            self.assertEqual([error.message for error in validator.iter_errors(config)], [])

    def test_readme_download_links_match_the_published_files(self):
        readme = (ROOT / 'README.md').read_text(encoding='utf-8')
        workflow = (ROOT / '.github/workflows/release.yml').read_text(encoding='utf-8')
        for _, _, name in installer.PACKAGES.values():
            self.assertIn(f'/releases/latest/download/{name}', readme)
            self.assertIn(f'file: {name}', workflow)


if __name__ == '__main__':
    unittest.main()
