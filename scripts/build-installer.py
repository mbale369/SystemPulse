"""Build the double-click installer of the current system: .deb, .exe or .dmg.

Run on the target system itself, after `npm ci` in apps/desktop. Nothing is
installed, published or signed with a paid certificate. Output: artifacts/.
"""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / 'apps/desktop'
ARTIFACTS = ROOT / 'artifacts'
NOTICES = ARTIFACTS / 'THIRD-PARTY-LICENSES.txt'
# platform: (Tauri bundle, target folder, public file name kept stable for README links)
PACKAGES = {
    'linux': ('deb', 'release', 'SystemPulse-Linux.deb'),
    'win32': ('nsis', 'release', 'SystemPulse-Windows.exe'),
    'darwin': ('dmg', 'universal-apple-darwin/release', 'SystemPulse-macOS.dmg'),
}
MAC_TARGETS = ['aarch64-apple-darwin', 'x86_64-apple-darwin']


def shipped_targets(platform):
    if platform == 'darwin':
        return MAC_TARGETS
    details = subprocess.run(['rustc', '-vV'], check=True, stdout=subprocess.PIPE, encoding='utf-8').stdout
    return [next(line[6:] for line in details.splitlines() if line.startswith('host: '))]


def mcp_binary(platform):
    return ROOT / 'target/release' / ('systempulse-mcp.exe' if platform == 'win32' else 'systempulse-mcp')


def bundle_config(platform):
    """Overlay merged by Tauri. The MCP server must sit beside the application."""
    mcp = str(mcp_binary(platform))
    bundle = {
        'active': True, 'category': 'Utility',
        'shortDescription': 'La santé de votre ordinateur, en clair',
        'longDescription': 'Affiche la mémoire, le processeur, la température et le stockage. Tout reste sur votre ordinateur.',
        'license': 'MIT',
        'resources': {str(ROOT / 'LICENSE'): 'LICENSE.txt', str(NOTICES): NOTICES.name},
    }
    if platform == 'linux':
        bundle['linux'] = {'deb': {'section': 'utils', 'files': {'/usr/bin/systempulse-mcp': mcp}}}
    elif platform == 'darwin':
        # "-" is a free ad-hoc signature: it runs on Apple Silicon but is not notarized.
        bundle['macOS'] = {'signingIdentity': '-', 'files': {'MacOS/systempulse-mcp': mcp}}
    else:
        bundle['resources'][mcp] = 'systempulse-mcp.exe'
        bundle['windows'] = {
            # Windows 11 already has WebView2; otherwise Microsoft's installer adds it.
            'webviewInstallMode': {'type': 'embedBootstrapper'},
            'nsis': {'installMode': 'currentUser', 'languages': ['French', 'English']},
        }
    return {'bundle': bundle}


def run(command, cwd=ROOT):
    subprocess.run([str(part) for part in command], cwd=cwd, check=True)


def license_text(name, version, expression, directory, source, authors=()):
    """One package's notice: license, authors and source, even when it ships no license file."""
    files = sorted(p for pattern in ['LICEN[SC]E*', 'COPYING*', 'COPYRIGHT*', 'UNLICENSE*', 'NOTICE*']
                   for p in directory.glob(pattern) if p.is_file() and not p.is_symlink() and p.stat().st_size < 1024**2)
    if not files and not expression:
        raise ValueError(f'No license information for {name} {version}')
    body = [p.read_text(encoding='utf-8', errors='replace').strip() for p in files] or ['This package ships no license file; the declared license above applies.']
    # MPL-2.0 requires telling recipients where the source code is.
    heading = [f'{"=" * 78}\n{name} {version} — {expression or "see text"}', f'Source: {source}']
    if authors:
        heading.append('Authors: ' + ', '.join(authors))
    return '\n\n'.join(['\n'.join(heading), *body])


def third_party_notices(platform):
    entries = {}
    filters = [part for target in shipped_targets(platform) for part in ('--filter-platform', target)]
    for manifest in [ROOT / 'Cargo.toml', DESKTOP / 'src-tauri/Cargo.toml']:
        data = json.loads(subprocess.run(['cargo', 'metadata', '--locked', '--format-version', '1', *filters, '--manifest-path', str(manifest)],
                                         check=True, stdout=subprocess.PIPE, encoding='utf-8').stdout)
        active = {node['id'] for node in data['resolve']['nodes']}
        for package in data['packages']:
            if package['id'] in active and not package['name'].startswith('systempulse-'):
                directory = Path(package['manifest_path']).parent
                entries[package['name'], package['version']] = license_text(
                    package['name'], package['version'], package.get('license'), directory, f"https://crates.io/crates/{package['name']}/{package['version']}", package.get('authors') or ())
    for name in json.loads((DESKTOP / 'package.json').read_text(encoding='utf-8'))['dependencies']:
        directory = DESKTOP / 'node_modules' / name
        package = json.loads((directory / 'package.json').read_text(encoding='utf-8'))
        entries[name, package['version']] = license_text(name, package['version'], package.get('license'), directory, f"https://www.npmjs.com/package/{name}/v/{package['version']}")
    return '\n\n\n'.join(entries[key] for key in sorted(entries)) + '\n'


def build(platform):
    bundle, folder, public_name = PACKAGES[platform]
    npm = shutil.which('npm')
    if not npm or not (DESKTOP / 'node_modules').is_dir():
        raise ValueError('Run "npm ci" in apps/desktop first')
    ARTIFACTS.mkdir(exist_ok=True)
    mcp = mcp_binary(platform)
    cargo = ['cargo', 'build', '--release', '--locked', '-p', 'systempulse-mcp-server']
    if platform == 'darwin':
        for target in MAC_TARGETS:
            run([*cargo, '--target', target])
        mcp.parent.mkdir(parents=True, exist_ok=True)
        run(['lipo', '-create', '-output', mcp, *[ROOT / 'target' / t / 'release/systempulse-mcp' for t in MAC_TARGETS]])
        # The outer ad-hoc signature requires nested executables to be signed already.
        run(['codesign', '--force', '--sign', '-', mcp])
    else:
        run(cargo)
    NOTICES.write_text(third_party_notices(platform), encoding='utf-8')
    config = ARTIFACTS / 'installer-config.json'
    config.write_text(json.dumps(bundle_config(platform), ensure_ascii=False, indent=2), encoding='utf-8')
    output = DESKTOP / 'src-tauri/target' / folder / 'bundle' / bundle
    before = {p: p.stat().st_mtime_ns for p in output.glob('*') if p.is_file()}
    target = ['--target', 'universal-apple-darwin'] if platform == 'darwin' else []
    run([npm, 'run', 'tauri', '--', 'build', '--ci', '--bundles', bundle, '--config', config, *target, '--', '--locked'], DESKTOP)
    suffix = Path(public_name).suffix
    built = [p for p in output.glob(f'*{suffix}') if before.get(p) != p.stat().st_mtime_ns]
    if len(built) != 1:
        raise ValueError(f'Expected one new {suffix} file, found {len(built)}')
    destination = ARTIFACTS / public_name
    shutil.copyfile(built[0], destination)
    return destination


def main():
    argparse.ArgumentParser(description=__doc__).parse_args()
    if sys.platform not in PACKAGES:
        raise SystemExit('Supported systems: Linux, Windows, macOS')
    if hasattr(os, 'getuid') and os.getuid() == 0:
        raise SystemExit('Never build as root')
    try:
        result = build(sys.platform)
    except (ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Installer not built: {error}')
    print(f'Installer ready: {result.relative_to(ROOT)} ({result.stat().st_size / 1024**2:.1f} MiB)')


if __name__ == '__main__':
    main()
