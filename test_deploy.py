"""Exercise packaging and deployment safeguards without making network requests."""
import base64
import gzip
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
spec = spec_from_file_location("deploy", HERE / "deploy.py")
deploy = module_from_spec(spec)
spec.loader.exec_module(deploy)


class ReleaseChecks(unittest.TestCase):
    def test_envelope_order_and_content(self):
        release = deploy.pack()
        bundle = json.loads(gzip.decompress(base64.b64decode(deploy.encode_bundle(release))))
        self.assertEqual(tuple(bundle), deploy.FILES)
        self.assertEqual({k: base64.b64decode(v) for k, v in bundle.items()}, release)

    def test_wrong_order(self):
        with patch.object(deploy, "FILES", deploy.FILES[::-1]), self.assertRaises(SystemExit):
            deploy.pack()

    def test_invalid_pages(self):
        for name in ['index.html', 'fr/index.html']:
            html = (deploy.ROOT / name).read_text(encoding='utf-8')
            for match, replacement in (
                    ('aj-end', 'incorrect'), ('GTM-WFVJDPRF', 'GTM-WFVJDPRF GTM-WFVJDPRF'),
                    ('rel="canonical"', 'rel="incorrect"'), ('game.js', 'unknown.js'),
                    ('</head>', '<meta name="robots" content="noindex"></head>')):
                with self.subTest(match=match, name=name), self.assertRaises(SystemExit):
                    deploy.validate_page(html.replace(match, replacement), name)

    def test_publish_guard(self):
        env = {'GITHUB_REPOSITORY': deploy.REPO, 'GITHUB_REF': 'refs/heads/main',
               'GITHUB_REPOSITORY_ID': '1506670489', 'GITHUB_SHA': 'new', 'GH_TOKEN': 'mock'}
        for key in ('GITHUB_REPOSITORY', 'GITHUB_REF', 'GITHUB_REPOSITORY_ID'):
            with patch.dict(deploy.os.environ, {**env, key: 'other'}), patch.object(deploy, 'get') as get:
                with self.assertRaises(SystemExit):
                    deploy.publish({})
                get.assert_not_called()
        with patch.dict(deploy.os.environ, env), patch.object(deploy, 'get', return_value=b'{"sha":"other"}') as get:
            with self.assertRaises(SystemExit):
                deploy.publish({})
            get.assert_called_once()


if __name__ == '__main__':
    unittest.main()
