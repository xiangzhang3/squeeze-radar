import hashlib
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from updater import select, redirect, check, store_verified, DOWNLOAD, SUFFIX


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.asset = dict(state="uploaded", size=3, digest="sha256:"+hashlib.sha256(b"app").hexdigest())
        self.release = dict(tag_name="v0.10.1", draft=False, prerelease=False, assets=[self.asset])
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.path = Path(self.folder.name)/"update.exe"
        self.target("win32")

    def target(self, platform):
        name = "Squeeze-Radar-0.10.1-" + SUFFIX[platform]
        self.asset.update(name=name, browser_download_url=DOWNLOAD+"v0.10.1/"+name)

    def test_only_greater_and_matching_platform(self):
        for platform in SUFFIX:
            self.target(platform)
            self.assertEqual(select(self.release,"0.9.9",platform)[0],"0.10.1")
            for old in ("0.10.1","1.0.0"):
                self.assertIsNone(select(self.release,old,platform))
        self.assertIsNone(select(self.release,"0.1.0","win32"))

    def test_prerelease_missing_digest_wrong_host(self):
        for flag in ("draft","prerelease"):
            self.assertIsNone(select(dict(self.release,**{flag:True}),"0.5.0","win32"))
        for edits in (dict(digest=None),dict(size=0),dict(browser_download_url="https://unexpected.invalid/a.exe")):
            self.assertIsNone(select(dict(self.release,assets=[dict(self.asset,**edits)]),"0.5.0","win32"))
        for url in ("http://github.com/test","https://github.com.invalid/","https://user@github.com/x"):
            with self.assertRaises(ValueError):
                redirect("https://github.com/",url)

    def test_partial_or_corrupt_package_never_installs(self):
        for payload in (b"ap",b"bad",b"app!"):
            with self.assertRaises(ValueError):
                store_verified([payload], self.path,3,self.asset["digest"][7:],time.monotonic()+10)
            self.assertFalse(any(self.path.parent.iterdir()))
        store_verified([b"a",b"pp"], self.path,3,self.asset["digest"][7:],time.monotonic()+10)
        self.assertEqual(self.path.read_bytes(),b"app")

    @patch("updater.requests.Session")
    def test_opt_out_no_request(self, session):
        (self.path.parent/"updates-off").touch()
        self.assertIsNone(check(self.path.parent, "0.5.0", "win32"))
        session.assert_not_called()

    @patch("updater.requests.Session")
    def test_stable_download_and_redirect(self, session):
        from unittest.mock import MagicMock
        metadata = MagicMock(status_code=200)
        metadata.json.return_value = self.release
        redirect_response = MagicMock(is_redirect=True, headers={"Location":"https://release-assets.githubusercontent.com/file"})
        body = MagicMock(status_code=200,is_redirect=False)
        body.iter_content.return_value = [b"app"]
        responses = [metadata,redirect_response,body]
        for r in responses:
            r.__enter__.return_value = r
        client = session.return_value.__enter__.return_value
        client.get.side_effect = responses
        result = check(self.path.parent, "0.9.0", "win32")
        self.assertEqual(result["version"], "0.10.1")
        self.assertEqual((self.path.parent/"Updates"/result["name"]).read_bytes(),b"app")
        self.assertEqual(client.get.call_count, 3)
