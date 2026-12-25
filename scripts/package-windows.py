"""Assemble a local Windows x64 evaluation folder. No build, download or install.

Inputs must be final native Windows executables and Cargo metadata for both
workspaces. Never replaces an output directory, installs or configures a client.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct


def verify_pe(path: Path, subsystem: int):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 300 * 1024**2:
        raise ValueError('Missing, symbolic or oversized executable')
    with path.open('rb') as stream:
        header = stream.read(64)
        if len(header) != 64 or header[:2] != b'MZ':
            raise ValueError('Expected a Windows PE executable, not a Linux binary')
        offset = struct.unpack_from('<I', header, 60)[0]
        if not 64 <= offset <= min(path.stat().st_size - 96, 1024**2):
            raise ValueError('Invalid PE header offset')
        stream.seek(offset)
        pe = stream.read(96)
        if pe[:4] != b'PE\0\0' or struct.unpack_from('<H', pe, 4)[0] != 0x8664:
            raise ValueError('Expected Windows x86_64 PE')
        if struct.unpack_from('<H', pe, 24)[0] != 0x20b:
            raise ValueError('Expected PE32+')
        if struct.unpack_from('<H', pe, 92)[0] != subsystem:
            raise ValueError('Wrong PE subsystem: GUI=2, stdio MCP=3 required')


def license_inputs(metadata_files):
    packages = {}
    for metadata in metadata_files:
        data = json.loads(metadata.read_text(encoding='utf-8-sig'))
        active = {n['id'] for n in data['resolve']['nodes']} if data.get('resolve') else None
        # PowerShell's redirected native output must preserve a metadata object.
        for package in data['packages']:
            if active is not None and package['id'] not in active:
                continue
            name, version = package['name'], package['version']
            if name.startswith('systempulse-'):
                continue
            if any(c not in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._+' for c in name + version):
                raise ValueError('Unsafe package identity')
            directory = Path(package['manifest_path']).parent
            candidates = set()
            for pattern in ['LICENSE*', 'COPYING*', 'COPYRIGHT*', 'LICENCE*', 'UNLICENSE*']:
                candidates.update(p for p in directory.glob(pattern) if p.is_file())
            if package.get('license_file'):
                declared = Path(package['license_file'])
                candidates.add(declared if declared.is_absolute() else directory / declared)
            if not candidates:
                raise ValueError(f'License files missing for {name} {version}')
            files = []
            for path in sorted(candidates):
                if (path.is_symlink() or not path.is_file() or path.stat().st_size > 1024**2
                        or not path.resolve().is_relative_to(directory.resolve())):
                    raise ValueError('Unsafe license file')
                files.append((path.name, path.read_bytes()))
            key = f'{name}-{version}'
            entry = (package.get('license'), files)
            if key in packages and packages[key] != entry:
                raise ValueError('Conflicting dependency provenance')
            packages[key] = entry
    return packages


def frontend_license_inputs(directory):
    manifest = json.loads((directory / 'package.json').read_text(encoding='utf-8'))
    packages = {}
    for name in manifest['dependencies']:
        path = directory / 'node_modules' / name
        package = json.loads((path / 'package.json').read_text(encoding='utf-8'))
        files = [(p.name, p.read_bytes()) for p in sorted(path.glob('LICENSE*'))
                 if p.is_file() and not p.is_symlink() and p.stat().st_size < 1024**2]
        if not files:
            raise ValueError(f'Frontend license missing for {name}')
        packages['npm-' + name.replace('/', '-').replace('@', '') + '-' + package['version']] = (package.get('license'), files)
    return packages


def assemble(desktop: Path, mcp: Path, output: Path, metadata_files, frontend_directory=None):
    verify_pe(desktop, 2)
    verify_pe(mcp, 3)
    packages = license_inputs(metadata_files)
    if not packages:
        raise ValueError('Dependency license inventory is empty')
    root = Path(__file__).resolve().parents[1]
    packages.update(frontend_license_inputs(frontend_directory or root / 'apps/desktop'))
    # mkdir is exclusive; partial failures remain inspectable and are never erased.
    output.mkdir(parents=False, exist_ok=False)
    shutil.copyfile(desktop, output / 'systempulse-desktop.exe')
    shutil.copyfile(mcp, output / 'systempulse-mcp.exe')
    shutil.copyfile(root / 'docs/development/WINDOWS11.md', output / 'README-WINDOWS11.md')
    shutil.copyfile(root / 'LICENSE', output / 'LICENSE.txt')
    (output / 'DISTRIBUTION-NOTICE.txt').write_text(
        'SystemPulse evaluation build. Windows 11 qualification pending.\n'
        'SystemPulse is distributed under the MIT license; see LICENSE.txt.\n'
        'Third-party license texts are preserved in third-party/.\n'
        'No automatic startup or AI client configuration is performed.\n', encoding='utf-8')
    notices = []
    for identity, (expression, files) in sorted(packages.items()):
        directory = output / 'third-party' / identity
        directory.mkdir(parents=True)
        for name, content in files:
            (directory / name).write_bytes(content)
        notices.append({'package': identity, 'license': expression})
    (output / 'third-party' / 'inventory.json').write_text(json.dumps(notices, indent=2) + '\n', encoding='utf-8')
    hashes = {p.relative_to(output).as_posix(): digest(p)
              for p in sorted(output.rglob('*')) if p.is_file()}
    (output / 'SHA256SUMS.json').write_text(json.dumps(hashes, indent=2) + '\n', encoding='utf-8')
    return hashes


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def verify_bundle(directory: Path):
    verify_pe(directory / 'systempulse-desktop.exe', 2)
    verify_pe(directory / 'systempulse-mcp.exe', 3)
    hashes = json.loads((directory / 'SHA256SUMS.json').read_text(encoding='utf-8'))
    actual = {p.relative_to(directory).as_posix() for p in directory.rglob('*') if p.is_file()}
    if any(p.is_symlink() for p in directory.rglob('*')):
        raise ValueError('Symbolic distribution files refused')
    if actual != set(hashes) | {'SHA256SUMS.json'}:
        raise ValueError('Unexpected or missing distribution files')
    for name, expected in hashes.items():
        path = directory / name
        if digest(path) != expected:
            raise ValueError('Distribution integrity mismatch')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--desktop', type=Path)
    parser.add_argument('--mcp', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--metadata', type=Path, action='append')
    parser.add_argument('--verify', type=Path)
    args = parser.parse_args()
    if args.verify:
        verify_bundle(args.verify)
        print('PASS Windows PE architecture/subsystems and distribution hashes')
    elif all([args.desktop, args.mcp, args.output, args.metadata]):
        hashes = assemble(args.desktop, args.mcp, args.output, args.metadata)
        verify_bundle(args.output)
        print(f'PASS Windows evaluation folder assembled; {len(hashes)} files hashed')
    else:
        parser.error('Specify --verify or all assembly inputs')


if __name__ == '__main__':
    main()
