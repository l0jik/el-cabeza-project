#!/usr/bin/env python3
"""
A new Android app without the Android SDK: the one in download/ with today's game in it.

  npm run build:link && python3 scripts/refill-app.py

Only the game's own files change (assets/game/, from dist-link/) and the version's number, one up. The shell round them
is the compiled one that is there, so after a change in android/ this refuses: then it takes `npm run build:app`.
Needs zipalign and apksigner (apt-get install zipalign apksigner). Signed as android/app/build.gradle does it, with the
key for installing straight onto a phone.
"""
import os, struct, subprocess, sys, tempfile, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APK, GAME, KEY = f'{ROOT}/download/cabeza-singularity.apk', f'{ROOT}/dist-link', f'{ROOT}/../android/app/el-cabeza-sideload.jks'
STORED = ('.mp3', '.webp', '.jpg', '.png')  # pressed already; read straight out of the app
VERSION_CODE = 0x0101021B


def raised(manifest: bytes) -> tuple[bytes, int]:
    """The app's manifest, as Android keeps it, with its version one higher."""
    out, at, ids = bytearray(manifest), 8, ()
    while at < len(out):
        kind, head, size = struct.unpack_from('<HHI', out, at)
        if kind == 0x0180:  # which names are Android's own
            ids = struct.unpack_from(f'<{(size - head) // 4}I', out, at + head)
        if kind == 0x0102:  # an element
            first, each, count = struct.unpack_from('<HHH', out, at + head + 8)
            for n in range(count):
                a = at + head + first + n * each
                name = struct.unpack_from('<I', out, a + 4)[0]
                if name < len(ids) and ids[name] == VERSION_CODE:
                    code = struct.unpack_from('<I', out, a + 16)[0] + 1
                    struct.pack_into('<I', out, a + 16, code)
                    return bytes(out), code
        at += size
    raise SystemExit('no version number found in the app')


def when(*paths: str) -> int:
    done = subprocess.run(['git', 'log', '-1', '--format=%ct', '--', *paths], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    return int(done or 0)


def main() -> None:
    if not os.path.exists(f'{GAME}/index.html'):
        raise SystemExit('no game to put in: run npm run build:link first')
    changed = subprocess.run(['git', 'status', '--porcelain', '--', 'android'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    if changed or when('android') > when('download/cabeza-singularity.apk'):
        raise SystemExit('android/ has changed since this app was built: it has to be built anew, npm run build:app')
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(APK) as was:
        rough, even = f'{tmp}/rough.apk', f'{tmp}/even.apk'
        with zipfile.ZipFile(rough, 'w') as out:
            def put(name: str, data: bytes, how: int) -> None:
                entry = zipfile.ZipInfo(name, (1981, 1, 1, 1, 1, 2))
                entry.compress_type, entry.external_attr = how, 0
                out.writestr(entry, data, compresslevel=9)
            code = 0
            for e in was.infolist():
                if e.filename.startswith('assets/game/'):
                    continue
                data = was.read(e)
                if e.filename == 'AndroidManifest.xml':
                    data, code = raised(data)
                put(e.filename, data, e.compress_type)
            files = sorted(os.path.relpath(os.path.join(d, f), GAME) for d, _, fs in os.walk(GAME) for f in fs)
            for f in files:
                with open(f'{GAME}/{f}', 'rb') as src:
                    put(f'assets/game/{f}', src.read(), zipfile.ZIP_STORED if f.endswith(STORED) else zipfile.ZIP_DEFLATED)
        env = {**os.environ, 'JAVA_TOOL_OPTIONS': ''}
        subprocess.run(['zipalign', '-f', '4', rough, even], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(['apksigner', 'sign', '--ks', KEY, '--ks-pass', 'pass:elcabeza-sideload', '--ks-key-alias', 'el-cabeza', '--key-pass', 'pass:elcabeza-sideload',
                        '--min-sdk-version', '26', '--v1-signing-enabled', 'false', '--v2-signing-enabled', 'true', '--v3-signing-enabled', 'false', '--v4-signing-enabled', 'false', even], check=True, env=env)
        subprocess.run(['apksigner', 'verify', '--min-sdk-version', '26', even], check=True, env=env)
        with open(even, 'rb') as src:
            fresh = src.read()
    with open(APK, 'wb') as to:
        to.write(fresh)
    print(f'version {code}, {len(files)} files of the game, {len(fresh) / 1e6:.1f} MB')


if __name__ == '__main__':
    sys.exit(main())
