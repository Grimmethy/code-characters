import json
import os
import pathlib
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

import serve


class Owned(unittest.TestCase):
    def setUp(self):
        self.box = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.box.name)
        (root / 'models').mkdir()
        (root / 'models/index.json').write_text(json.dumps([{'file': 'hers'}, {'file': 'baker'}]))
        for name in ('hers', 'baker'):
            (root / f'models/{name}.glb').write_bytes(b'x')
        self.root = root
        self.start('127.0.0.1')

    def start(self, address, owners=None):
        self.s = serve.server(0, address, owners or {'hers': {'me-login'}}, self.root)
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.addCleanup(self.s.server_close)
        self.addCleanup(self.s.shutdown)

    def tearDown(self):
        self.box.cleanup()

    def get(self, path, login=None, method='GET'):
        ask = urllib.request.Request(f'http://127.0.0.1:{self.s.server_address[1]}/{path}', headers={'Tailscale-User-Login': login} if login else {}, method=method)
        try:
            with urllib.request.urlopen(ask) as r:
                self.assertEqual(r.headers['Cache-Control'], 'no-cache')
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            body = e.read()
            e.close()
            return e.code, body

    def test_her_owner_gets_her(self):
        self.assertEqual(self.get('models/hers.glb', 'Me-login')[0], 200)
        self.assertEqual(json.loads(self.get('models/index.json', 'me-login')[1]), [{'file': 'hers', 'mine': True}, {'file': 'baker'}])

    def test_nobody_else_does(self):
        for who in (None, 'other-login', 'me-login.evil'):
            for path in ('models/hers.glb', 'models/%68ers.glb', 'models//hers.glb', 'models/x/../hers.glb', 'models/hers.glb?a', 'models/HERS.glb'):
                self.assertEqual(self.get(path, who)[0], 404, (who, path))
            self.assertEqual(self.get('models/hers.glb', who, 'HEAD')[0], 404)
            self.assertEqual(json.loads(self.get('models/index.json', who)[1]), [{'file': 'baker'}])
            self.assertEqual(self.get('models/baker.glb', who)[0], 200)

    def test_refusals_never_name_the_locked_character(self):
        paths = ('models/hers.glb', 'models/%68ers.glb', 'models//hers.glb', 'models/x/../hers.glb', 'models/HERS.glb', 'models/%2e%2e/models/hers.glb', 'models%2fhers.glb', 'models/./hers.glb')
        for who in (None, 'other-login', 'me-login.evil'):
            for path in paths:
                code, body = self.get(path, who)
                self.assertEqual(code, 404, (who, path))
                self.assertNotIn(b'hers', body.lower(), (who, path))

    def test_a_symlink_to_her_is_refused(self):
        os.symlink(self.root / 'models/hers.glb', self.root / 'models/link.glb')
        self.assertEqual(self.get('models/link.glb', 'other-login')[0], 404)
        self.assertEqual(self.get('models/link.glb', 'me-login')[0], 200)

    def test_a_dotted_character_name_is_locked(self):
        (self.root / 'models/a.b.glb').write_bytes(b'x')
        self.start('127.0.0.1', {'a.b': {'me-login'}})
        self.assertEqual(self.get('models/a.b.glb', 'other-login')[0], 404)
        self.assertEqual(self.get('models/a.b.glb', 'me-login')[0], 200)

    def test_the_settings_key_is_matched_in_any_case(self):
        self.start('127.0.0.1', {'Hers': {'me-login'}})
        self.assertEqual(self.get('models/hers.glb', 'other-login')[0], 404)
        self.assertEqual(self.get('models/HERS.glb', 'other-login')[0], 404)
        self.assertEqual(self.get('models/hers.glb', 'me-login')[0], 200)

    def test_the_directory_listing_hides_her(self):
        code, body = self.get('models/', 'other-login')
        self.assertEqual(code, 200)
        self.assertNotIn(b'hers', body)
        self.assertIn(b'baker.glb', body)
        self.assertIn(b'hers.glb', self.get('models/', 'me-login')[1])

    def test_a_login_is_not_believed_on_an_open_address(self):
        self.start('0.0.0.0')
        self.assertEqual(self.get('models/hers.glb', 'me-login')[0], 404)

    def test_every_version_of_the_code_has_its_own_address(self):
        (self.root / 'index.html').write_text('<script src="viewer.js"></script>')
        (self.root / 'viewer.js').write_text('one')
        first = self.get('index.html?new')[1]
        self.assertEqual(first, self.get('')[1])
        link = first.decode().split('"')[1]
        self.assertRegex(link, r'^v/[0-9a-f]{10}/viewer.js$')
        self.assertEqual(self.get(link)[1], b'one')
        (self.root / 'viewer.js').write_text('two')
        self.assertNotEqual(first, self.get('index.html')[1])
        self.assertEqual(self.get(link.replace('viewer.js', 'models/hers.glb'))[0], 404)

    def test_a_broken_list_is_an_error(self):
        (self.root / 'owned.json').write_text('{')
        with self.assertRaises(ValueError):
            serve.owned(self.root / 'owned.json')

    def test_a_list_of_the_wrong_shape_is_an_error(self):
        (self.root / 'owned.json').write_text('["hers"]')
        with self.assertRaises(ValueError):
            serve.owned(self.root / 'owned.json')

    def test_a_login_written_as_a_string_is_an_error(self):
        (self.root / 'owned.json').write_text('{"hers": "me-login"}')
        with self.assertRaises(ValueError):
            serve.owned(self.root / 'owned.json')

    def test_a_missing_list_stops_startup(self):
        with self.assertRaises(FileNotFoundError):
            serve.owned(self.root / 'missing.json')

    def test_refusals_are_not_cacheable(self):
        for who in (None, 'other-login', 'me-login.evil'):
            ask = urllib.request.Request(f'http://127.0.0.1:{self.s.server_address[1]}/models/hers.glb', headers={'Tailscale-User-Login': who} if who else {})
            try:
                urllib.request.urlopen(ask)
                self.fail((who, 'was let in'))
            except urllib.error.HTTPError as e:
                self.assertEqual(e.code, 404, who)
                self.assertEqual(e.headers['Cache-Control'], 'no-cache', who)
                e.close()

    def test_her_owner_can_head_her(self):
        self.assertEqual(self.get('models/hers.glb', 'me-login', 'HEAD')[0], 200)

    def test_the_directory_listing_shows_her_to_her_owner(self):
        self.assertIn(b'hers.glb', self.get('models/', 'me-login')[1])

    def test_every_listed_owner_gets_her(self):
        self.start('127.0.0.1', {'hers': {'me-login', 'second-login'}})
        self.assertEqual(self.get('models/hers.glb', 'me-login')[0], 200)
        self.assertEqual(self.get('models/hers.glb', 'second-login')[0], 200)
        self.assertEqual(self.get('models/hers.glb', 'other-login')[0], 404)

    def test_names_and_logins_are_case_folded_on_load(self):
        (self.root / 'owned.json').write_text('{"Hers": ["Me-Login"]}')
        self.assertEqual(serve.owned(self.root / 'owned.json'), {'hers': {'me-login'}})


if __name__ == '__main__':
    unittest.main()
