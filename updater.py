"""First-party stable desktop releases only. No account or device telemetry."""
import hashlib
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from urllib.parse import urljoin, urlsplit

import requests

REPO = "xiangzhang3/squeeze-radar"
LATEST = "https://api.github.com/repos/" + REPO + "/releases/latest"
DOWNLOAD = "https://github.com/" + REPO + "/releases/download/"
SUFFIX = {"win32": "Windows-x64-Setup.exe", "darwin": "macOS-arm64.dmg"}
MAX_SIZE = 150 * 1024 * 1024


def version(value):
    if not re.fullmatch(r"(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}", value):
        raise ValueError("bad release version")
    return tuple(map(int, value.split(".")))


def select(release, current, platform):
    if release.get("prerelease", True) or release.get("draft", True):
        return None
    tag = release["tag_name"]
    if not tag.startswith("v") or version(tag[1:]) <= version(current):
        return None
    name = "Squeeze-Radar-" + tag[1:] + "-" + SUFFIX[platform]
    url = DOWNLOAD + tag + "/" + name
    matches = [a for a in release["assets"] if a["name"] == name]
    if len(matches) != 1:
        return None
    a = matches[0]
    if (a.get("state") != "uploaded" or a.get("browser_download_url") != url or
            not re.fullmatch(r"sha256:[0-9a-f]{64}", a.get("digest") or "") or
            not 0 < a["size"] <= MAX_SIZE):
        return None
    return tag[1:], url, name, a["size"], a["digest"][7:]


def redirect(previous, target):
    url = urljoin(previous, target)
    parsed = urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc not in {
        "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"
    }:
        raise ValueError("untrusted release redirect")
    return url


def store_verified(chunks, path, size, digest, deadline):
    h = hashlib.sha256()
    written = 0
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, suffix=".part") as f:
            tmp = Path(f.name)
            for chunk in chunks:
                written += len(chunk)
                if written > size or time.monotonic() > deadline:
                    raise ValueError("download exceeded limits")
                h.update(chunk)
                f.write(chunk)
            f.flush()
            os.fsync(f.fileno())
        if written != size or h.hexdigest() != digest:
            raise ValueError("release did not verify")
        os.replace(tmp, path)
    finally:
        if tmp:
            tmp.unlink(missing_ok=True)


def check(folder, current, platform=sys.platform):
    """Return only a complete, verified, strictly newer stable package."""
    if platform not in SUFFIX or (folder/"updates-off").exists():
        return None
    with requests.Session() as session:
        session.headers.update({"User-Agent":"Squeeze-Radar-Updater","Accept-Encoding":"identity"})
        session.trust_env = False
        with session.get(LATEST, timeout=(2,3), allow_redirects=False) as r:
            if r.status_code != 200:
                return None
            selected = select(r.json(), current, platform)
        if not selected:
            return None
        target, url, name, size, digest = selected
        cache = folder/"Updates"
        cache.mkdir(exist_ok=True, parents=True)
        path = cache/name
        deadline = time.monotonic() + 90
        for _ in range(4):
            with session.get(url, stream=True, allow_redirects=False, timeout=(4,10)) as response:
                if response.is_redirect:
                    url = redirect(url, response.headers["Location"])
                    continue
                if response.status_code != 200:
                    return None
                store_verified(response.iter_content(131072), path, size, digest, deadline)
                return dict(version=target, name=name, sha256=digest)
    return None
