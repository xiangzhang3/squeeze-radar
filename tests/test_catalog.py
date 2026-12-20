import unittest
from tools.catalog import history, notes, data_for, digest, REPO


class Catalog(unittest.TestCase):
    def test_bilingual_history(self):
        row = history()[0]
        self.assertTrue(all(row[lang][0] in notes(row) for lang in ("en","zh")))

    def test_only_published_installer_counts(self):
        name = "Squeeze-Radar-0.5.0-Windows-x64-Setup.exe"
        entry = {"name":name,"state":"uploaded","download_count":17,
                 "browser_download_url":REPO+"/releases/download/v0.5.0/"+name,
                 "digest":"sha256:"+"0"*64}
        row = {"version":"0.5.0","updated":"2026-12-20 21:11"}
        rel = dict(tag_name="v0.5.0",draft=False,prerelease=False,
                   published_at="2026-12-20T14:01:00Z", assets=[entry,dict(entry,name="SHA256SUMS.txt")])
        stamp, assets = data_for(row,[rel])
        self.assertEqual(stamp,"2026-12-20 22:01")
        self.assertEqual(list(assets),["Windows x64"])
        self.assertEqual(digest(assets),["0"*64+"  "+name])
        self.assertFalse(data_for(row,[dict(rel,draft=True)])[1])
        self.assertFalse(data_for(row,[dict(rel,prerelease=True)])[1])
        self.assertFalse(data_for(row,[])[1])
