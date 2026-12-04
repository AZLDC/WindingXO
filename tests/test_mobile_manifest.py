import json
import struct
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

class MobileManifestTests(unittest.TestCase):
    def test_relative_install_entry_and_real_icon_sizes(self):
        manifest=json.loads((ROOT/'manifest.webmanifest').read_text(encoding='utf-8'))
        self.assertEqual(manifest['start_url'],'./index.html')
        self.assertEqual(manifest['scope'],'./')
        self.assertEqual(manifest['display'],'fullscreen')
        for icon in manifest['icons']:
            self.assertFalse(icon['src'].startswith('/'))
            data=(ROOT/icon['src']).read_bytes()
            self.assertEqual(data[:8],b'\x89PNG\r\n\x1a\n')
            width,height=struct.unpack('>II',data[16:24])
            self.assertEqual(f'{width}x{height}',icon['sizes'])
        self.assertTrue((ROOT/'assets/icons/winding-app-180.png').is_file())

if __name__=='__main__':
    unittest.main()
