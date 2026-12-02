"""Portable assembly tests with synthetic PE fixtures, never claimed as Windows execution."""
import importlib.util
import json
from pathlib import Path
import struct
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('windows_package', ROOT / 'scripts/package-windows.py')
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


class WindowsPackageTests(unittest.TestCase):
    def setUp(self):
        # Test artifacts are retained; no deletion of user files or caches.
        self.root = Path(tempfile.mkdtemp(prefix='systempulse-pe-test-'))
        self.desktop = self.pe('desktop.exe', 2)
        self.mcp = self.pe('mcp.exe', 3)
        dependency = self.root / 'dependency'
        dependency.mkdir()
        (dependency / 'LICENSE-MIT').write_text('synthetic license fixture')
        self.metadata = self.root / 'metadata.json'
        self.metadata.write_text(json.dumps({'packages':[{'name':'fixture','version':'1.0.0','manifest_path':str(dependency / 'Cargo.toml'),'license':'MIT'}]}))
        self.frontend = self.root / 'frontend'
        (self.frontend / 'node_modules/example').mkdir(parents=True)
        (self.frontend / 'package.json').write_text('{"dependencies":{"example":"1.0.0"}}')
        (self.frontend / 'node_modules/example/package.json').write_text('{"version":"1.0.0","license":"MIT"}')
        (self.frontend / 'node_modules/example/LICENSE').write_text('synthetic npm license')
        self.output = self.root / 'Output with spaces and accents é'

    def pe(self, name, subsystem, machine=0x8664):
        data = bytearray(256)
        data[:2] = b'MZ'
        struct.pack_into('<I', data, 60, 64)
        data[64:68] = b'PE\0\0'
        struct.pack_into('<H', data, 68, machine)
        struct.pack_into('<H', data, 88, 0x20b)
        struct.pack_into('<H', data, 156, subsystem)
        path = self.root / name
        path.write_bytes(data)
        return path

    def assemble(self):
        return package.assemble(self.desktop, self.mcp, self.output, [self.metadata], self.frontend)

    def test_assembly_preserves_binaries_licenses_and_hashes(self):
        hashes = self.assemble()
        package.verify_bundle(self.output)
        self.assertIn('systempulse-mcp.exe', hashes)
        self.assertEqual((self.output / 'systempulse-desktop.exe').read_bytes(), self.desktop.read_bytes())
        inventory = json.loads((self.output / 'third-party/inventory.json').read_text())
        self.assertEqual({p['package'] for p in inventory}, {'fixture-1.0.0','npm-example-1.0.0'})
        self.assertNotIn(str(self.root), (self.output / 'third-party/inventory.json').read_text())

    def test_existing_output_is_not_overwritten(self):
        self.assemble()
        before = (self.output / 'SHA256SUMS.json').read_bytes()
        with self.assertRaises(FileExistsError):
            self.assemble()
        self.assertEqual((self.output / 'SHA256SUMS.json').read_bytes(), before)

    def test_tampered_or_extra_distribution_files_are_refused(self):
        self.assemble()
        (self.output / 'systempulse-mcp.exe').write_bytes(b'invalid replacement')
        with self.assertRaises(ValueError):
            package.verify_bundle(self.output)
        (self.output / 'systempulse-mcp.exe').write_bytes(self.mcp.read_bytes())
        (self.output / 'unexpected.txt').write_text('extra')
        with self.assertRaises(ValueError):
            package.verify_bundle(self.output)

    def test_linux_arm64_wrong_subsystem_and_truncated_pe_are_refused(self):
        linux = self.root / 'linux.exe'
        linux.write_bytes(b'\x7fELF' + bytes(252))
        for path, subsystem in [(linux,2),(self.pe('arm.exe',2,0xaa64),2),(self.mcp,2)]:
            with self.assertRaises(ValueError):
                package.verify_pe(path, subsystem)
        for data in [b'MZ', b'MZ' + bytes(62)]:
            linux.write_bytes(data)
            with self.assertRaises(ValueError):
                package.verify_pe(linux, 2)

    def test_missing_licenses_fail_before_creating_output(self):
        self.metadata.write_text('{"packages":[]}')
        with self.assertRaises(ValueError):
            self.assemble()
        self.assertFalse(self.output.exists())

    def test_missing_dependency_license_and_unsafe_identity_are_refused(self):
        empty = self.root / 'no-license'
        empty.mkdir()
        data = json.loads(self.metadata.read_text())
        data['packages'][0]['manifest_path'] = str(empty / 'Cargo.toml')
        self.metadata.write_text(json.dumps(data))
        with self.assertRaises(ValueError):
            self.assemble()
        data['packages'][0]['name'] = '../unsafe'
        self.metadata.write_text(json.dumps(data))
        with self.assertRaises(ValueError):
            self.assemble()
        self.assertFalse(self.output.exists())

    def test_declared_license_cannot_read_outside_its_package(self):
        data = json.loads(self.metadata.read_text())
        data['packages'][0]['license_file'] = str(self.desktop)
        self.metadata.write_text(json.dumps(data))
        with self.assertRaises(ValueError):
            self.assemble()
        self.assertFalse(self.output.exists())


if __name__ == '__main__':
    unittest.main()
