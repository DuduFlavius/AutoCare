"""Validate an official direct APK against the currently distributed installer."""

import argparse
import json
import os
import re
import subprocess
from pathlib import Path, PurePosixPath


def signer(apksigner: Path, apk: Path) -> str:
    report = subprocess.check_output([apksigner, 'verify', '--print-certs', apk], text=True)
    digests = re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$', report, re.M)
    if len(digests) != 1:
        raise SystemExit('Expected exactly one verified Android APK signer')
    return digests[0].lower()


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('apk', type=Path)
    apk = cli.parse_args().apk
    root = Path(__file__).resolve().parents[1]
    tools = Path(os.environ['ANDROID_HOME']) / 'build-tools' / '36.0.0'
    downloads = root / 'public' / 'downloads'
    previous = json.loads((downloads / 'android-release.json').read_text())
    old_name = PurePosixPath(previous['url']).name
    if not re.fullmatch(r'AutoCare-[0-9.]+\.apk', old_name):
        raise SystemExit('Invalid previous Android installer path')

    fingerprint = signer(tools / 'apksigner', apk)
    if signer(tools / 'apksigner', downloads / old_name) != fingerprint:
        raise SystemExit('Candidate certificate differs from the public installer')
    associations = json.loads((root / 'public' / '.well-known' / 'assetlinks.json').read_text())
    allowed = {
        value.replace(':', '').lower()
        for entry in associations
        if 'delegate_permission/common.handle_all_urls' in entry['relation']
        and entry['target'].get('package_name') == 'ro.autocare.garage'
        for value in entry['target']['sha256_cert_fingerprints']
    }
    if fingerprint not in allowed:
        raise SystemExit('Candidate certificate is missing from AutoCare App Links')

    report = subprocess.check_output([tools / 'aapt', 'dump', 'badging', apk], text=True)
    package = re.search(r"^package: name='ro\.autocare\.garage' versionCode='(\d+)' versionName='([^']+)'", report, re.M)
    min_sdk = re.search(r"^sdkVersion:'(\d+)'", report, re.M)
    if not package or not min_sdk:
        raise SystemExit('Cannot verify the official Android package or SDK')
    gradle = (root / 'mobile' / 'android' / 'app' / 'build.gradle').read_text()
    configured_code = re.search(r'^\s*versionCode\s+(\d+)', gradle, re.M)
    configured_name = re.search(r'^\s*versionName\s+"([^"\n]+)"', gradle, re.M)
    if not configured_code or not configured_name or package.groups() != (configured_code[1], configured_name[1]):
        raise SystemExit('APK version metadata does not match the Android release configuration')
    if int(package[1]) <= previous['versionCode']:
        raise SystemExit('Use a version code greater than the public installer')
    if package[2] == previous['version']:
        raise SystemExit('Use a new version name so the public installer retains its original path')
    print(json.dumps({'versionCode': int(package[1]), 'version': package[2], 'minSdk': int(min_sdk[1])}))


if __name__ == '__main__':
    main()
