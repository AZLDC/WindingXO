import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'native'))
from ruler_settings import RulerSettings


class RulerSettingsTests(unittest.TestCase):
    def test_persistence_and_invalid_write_keeps_saved_value(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'settings.json'
            store = RulerSettings(path)
            self.assertIsNone(store.read())
            value = {'version': 1, 'groups': {key: {'x': -.05, 'y': .5, 'scale': .6, 'hole': .12, 'brightness': 4, 'speeds': [5] * count} for key, count in [('left', 4), ('top', 3), ('bottom', 3)]}}
            store.save(value)
            self.assertEqual(RulerSettings(path).read(), value)
            for invalid in [float('nan'), 99, True]:
                changed = json.loads(json.dumps(value))
                changed['groups']['left']['x'] = invalid
                with self.assertRaises(ValueError):
                    store.save(changed)
                self.assertEqual(store.read(), value)
            self.assertEqual([p.name for p in Path(folder).iterdir()], ['settings.json'])
            for key,count in [('left',4),('top',3),('bottom',3)]:
                value['groups'][key]['rings']=[{'outerWidth':1.6,'innerWidth':.7,'tickWidth':.4,'tickStep':5} for _ in range(count)]
            store.save(value)
            self.assertEqual(store.read(),value)
            invalid=json.loads(json.dumps(value))
            invalid['groups']['left']['rings'][0]['tickStep']=2.5
            with self.assertRaises(ValueError):
                store.save(invalid)
            self.assertEqual(store.read(),value)



if __name__ == '__main__':
    unittest.main()
