"""合成卷验证数学、物理新规则，旧版本迁移只使用临时数据库。"""
import copy
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import engine
import server
from excel_builder import _eligibility_formula


class RuleCalibration(unittest.TestCase):
    def test_all_boundaries_and_reference_grades(self):
        expected = {
            '数学': ([65, 84, 105, 125, 150], [(15,5,0,0), (35,20,5,0), (38,20,5,0), (40,25,10,0), (50,30,15,5)]),
            '物理': ([38, 50, 68, 82, 100], [(15,5,0,0), (35,20,5,0), (40,30,20,5), (45,35,20,10), (50,30,25,15)]),
        }
        for subject, (limits, rates) in expected.items():
            for i, upper in enumerate(limits):
                for mark in ((limits[i-1]+.01 if i else 0), upper):
                    band = engine.match_band(subject, mark)
                    self.assertEqual(tuple(round(band['rates'][tier]*100) for tier in '①②③④'), rates[i])
        for subject, floor in [('物理',73), ('化学',65)]:
            self.assertEqual(engine.compute_grade(subject, floor - 1), '不保分')
            self.assertEqual(engine.compute_grade(subject, floor), 'B-')
            self.assertEqual(engine.compute_grade(subject, 65, engine.ERMO_REFERENCE_RULES), 'B-')
            self.assertIn(f'>={floor}', _eligibility_formula(subject,'A1','B1',engine.DEFAULT_RULES))
        for name in ('语文', '英语', '化学'):
            self.assertEqual(engine.DEFAULT_RULES[name],engine._PREVIOUS_DEFAULT_RULES[name])

    def test_preserve_explicit_reference_custom_and_other_subjects(self):
        self.assertEqual(engine.migrate_calibrated_rules(engine._PREVIOUS_DEFAULT_RULES,1), engine.DEFAULT_RULES)
        self.assertEqual(engine.migrate_calibrated_rules(engine.ERMO_REFERENCE_RULES,1), engine.ERMO_REFERENCE_RULES)
        self.assertEqual(engine.migrate_calibrated_rules(engine.ERMO_REFERENCE_RULES,None), engine.DEFAULT_RULES)
        draft = copy.deepcopy(engine._PREVIOUS_DEFAULT_RULES)
        draft['物理']['grades'][3]['min'] = 70
        draft['数学']['bands'][2]['rates']['①'] = .43
        draft['化学']['grades'][3]['min'] = 68
        now = engine.migrate_calibrated_rules(draft,1)
        self.assertEqual(now['物理']['grades'][3]['min'],70)
        self.assertEqual(now['物理']['bands'],engine.DEFAULT_RULES['物理']['bands'])
        self.assertEqual(now['数学'],draft['数学'])
        self.assertEqual(now['化学'],draft['化学'])
        self.assertEqual(engine.migrate_calibrated_rules(now,2),now)

    def test_existing_sqlite_migrates_exactly_once_without_private_seeds(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server,'RUNTIME_DIR',folder):
            path = Path(folder,'workspace-v2.sqlite3')
            original = {'papers':[], 'students':{}, 'rules':engine._PREVIOUS_DEFAULT_RULES,
                        'syllabuses':[], 'rules_calibration_version':1, 'version':7}
            with sqlite3.connect(path) as db:
                db.execute('CREATE TABLE workspace(id INTEGER PRIMARY KEY,payload TEXT NOT NULL)')
                db.execute('INSERT INTO workspace VALUES(1,?)', (json.dumps(original),))
            for write in (False,True):
                db,state = server._open_snapshot(write)
                try:
                    self.assertEqual(state['rules'],engine.DEFAULT_RULES)
                    self.assertEqual((state['rules_calibration_version'],state['version']),(2,8))
                    self.assertEqual(state['students'],{})
                finally:
                    db.close()
