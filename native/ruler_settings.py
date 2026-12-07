"""圓尺本機設定；與文件資料分開保存。"""
import json
import math
import os
import tempfile
from pathlib import Path
from threading import Lock


def validate(value):
    if not isinstance(value, dict) or value.get('version') != 1 or not isinstance(value.get('groups'), dict):
        raise ValueError('無效的圓尺設定。')
    groups = {}
    for key, count in [('left', 4), ('top', 3), ('bottom', 3)]:
        group = value['groups'].get(key)
        if not isinstance(group, dict):
            raise ValueError('缺少圓尺組別。')
        clean = {}
        for field, low, high in [('x', -.3, 1.3), ('y', -.3, 1.3), ('scale', .2, 3), ('hole', .02, .75), ('brightness', 0, 4)]:
            number = group.get(field)
            if isinstance(number, bool) or not isinstance(number, (int, float)) or not math.isfinite(number) or not low <= number <= high:
                raise ValueError('無效的圓尺數值。')
            clean[field] = number
        speeds = group.get('speeds')
        if not isinstance(speeds, list) or len(speeds) != count or any(isinstance(n, bool) or not isinstance(n, (int, float)) or not math.isfinite(n) or not 0 <= n <= 60 for n in speeds):
            raise ValueError('無效的圓尺速度。')
        if 'rings' in group:
            rings=group['rings']
            if not isinstance(rings,list) or len(rings)!=count:
                raise ValueError('無效的圓環設定。')
            clean['rings']=[]
            for ring in rings:
                if not isinstance(ring,dict):
                    raise ValueError('無效的圓環設定。')
                clean_ring={}
                for field,low,high in [('outerWidth',0,6),('innerWidth',0,6),('tickWidth',0,6),('tickStep',1,90)]:
                    number=ring.get(field)
                    if isinstance(number,bool) or not isinstance(number,(int,float)) or not math.isfinite(number) or not low<=number<=high:
                        raise ValueError('無效的圓環數值。')
                    if field=='tickStep' and number!=int(number):
                        raise ValueError('刻度間隔必須為整數。')
                    clean_ring[field]=number
                clean['rings'].append(clean_ring)
        clean['speeds'] = speeds[:]
        groups[key] = clean
    result = {'version': 1, 'groups': groups}
    if 'rain' in value:
        rain = value['rain']
        if not isinstance(rain, dict):
            raise ValueError('無效的瀑布設定。')
        clean_rain = {}
        for field, low, high in [('x', -.3, 1.3), ('y', -.3, 1.3), ('width', 0, 1.6), ('height', 0, 1.6), ('start', -.3, 1.3), ('density', 0, 2), ('length', 1, 60), ('speed', 0, 4), ('randomness', 0, 1), ('speedRandomness', 0, 1), ('seed', 0, 999999)]:
            number = rain.get(field)
            if isinstance(number, bool) or not isinstance(number, (int, float)) or not math.isfinite(number) or not low <= number <= high:
                raise ValueError('無效的瀑布數值。')
            if field in {'length', 'seed'} and number != int(number):
                raise ValueError('瀑布長度與種子必須為整數。')
            clean_rain[field] = number
        if not isinstance(rain.get('glyphRandomness'), bool):
            raise ValueError('無效的換字設定。')
        clean_rain['glyphRandomness'] = rain['glyphRandomness']
        result['rain'] = clean_rain
    return result


class RulerSettings:
    def __init__(self, path):
        self.path = Path(path)
        self.lock = Lock()

    def read(self):
        with self.lock:
            if not self.path.exists():
                return None
            return validate(json.loads(self.path.read_text(encoding='utf-8')))

    def save(self, value):
        value = validate(value)
        with self.lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            temporary = None
            try:
                with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=self.path.parent, delete=False) as stream:
                    temporary = Path(stream.name)
                    json.dump(value, stream, ensure_ascii=False, allow_nan=False)
                os.replace(temporary, self.path)
            finally:
                if temporary is not None and temporary.exists():
                    temporary.unlink()
        return value
