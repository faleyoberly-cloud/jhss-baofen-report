"""Isolated release checks. Uses only synthetic records and local ZIPs."""
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

import openpyxl

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from engine import evaluate_cohort
from excel_builder import build_paper_analysis_workbook, workbook_to_bytes, build_cc_cr_export_workbook
from server import _build_import_template
from security.keys import password_hash
from build_production_v323 import OUT, BASE, PIN, sha

def check_export():
    paper=json.loads((ROOT/"data/papers.json").read_text())[0]
    dangerous=["=CMD|fixture","+value","-value","@value","\tvalue","\rvalue","  =value"]
    rows=[dict(id="fake_"+str(i),name=text,class_type="合成",class_name=text,scores={},paper_id=paper["id"],contract_score=text) for i,text in enumerate(dangerous)]
    paper["name"]=dangerous[0]
    paper["questions"][0]["section"]=dangerous[1]
    paper["questions"][0]["tag"]=dangerous[3]
    paper["questions"][0]["answer"]=dangerous[2]
    analysis=build_paper_analysis_workbook(paper,cohort_eval=evaluate_cohort(paper,rows))
    for wb in [analysis, _build_import_template(paper),build_cc_cr_export_workbook([paper],{paper["id"]:rows})]:
        raw=workbook_to_bytes(wb)
        book=openpyxl.load_workbook(io.BytesIO(raw))
        cells=[c for sheet in book for row in sheet for c in row if c.value is not None]
        formulas=[str(c.value) for c in cells if c.data_type=="f"]
        assert not any("CMD|" in f for f in formulas)
        assert not any(c.value in dangerous for c in cells)
        if wb is analysis:
            assert all(any(c.data_type=="s" and c.value=="'"+value for c in cells) for value in dangerous)
            assert any("SUM(" in f for f in formulas)
    print("PASS Python XLSX, import template, CC/CR and analysis. 7 text cases escaped, calculated cells preserved.")
    assert re.fullmatch(r'pbkdf2-sha256\$600000\$[a-f0-9]{32}\$[a-f0-9]{64}',password_hash('synthetic password for test'))

def check_bundle():
    assert sha(BASE.read_bytes())==PIN
    with ZipFile(OUT) as z, ZipFile(BASE) as old:
        assert z.testzip() is None
        def seed(arch):
            raw=arch.read('index.html').decode().split('window.__OFFLINE_DB__ = ',1)[1]
            return json.JSONDecoder().raw_decode(raw)[0]
        actual,prev=seed(z),seed(old)
        assert actual['students']=={}
        for k in ['papers','syllabuses','difficulty_levels','tags']:assert actual[k]==prev[k]
        assert len(actual['papers'])==13 and len(actual['syllabuses'])==40
        assert all(s['grade']=='高三' for s in actual['syllabuses'])
        assert 'rules' not in actual and 'default_rules' not in actual
        assert not any(f.endswith(('.env','.xlsx','.sqlite','.map','.bak','.zip','.py')) for f in z.namelist())
        for f in z.namelist():
            data=z.read(f)
            if f.startswith('edge-functions/'):assert data==(ROOT/f).read_bytes()
            if f.endswith(('.js','.html')):
                assert not re.search(rb"""['"]jhss['"]|Access-Control-Allow-Origin['"]?\s*:\s*["']\*|X-JHSS-Staff-Key|dev_unauthenticated""",data,re.I)
        assert b'Disallow: /' in z.read('robots.txt')
        h={x['key']:x['value'] for x in json.loads(z.read('edgeone.json'))['headers'][0]['headers']}
        assert len(h)==7 and "script-src-attr 'none'" in h["Content-Security-Policy"]
    print("PASS ZIP / pinned V3.22 base / 13 unchanged papers / 40 unchanged syllabuses / no students or rule presets in HTML / headers / standalone routes")

def check_browser(d):
    import fitz
    cohort=openpyxl.load_workbook(d/'cohort.xlsx')
    cells=[c for sheet in cohort for row in sheet for c in row]
    assert any(c.data_type=='s' and c.value=="'=CMD|fixture" for c in cells)
    assert any(c.data_type=='f' and 'SUM(' in c.value for c in cells)
    assert not any(c.data_type=='f' and 'CMD|' in c.value for c in cells)
    links=openpyxl.load_workbook(d/'batch.xlsx').active
    assert links.max_row==3 and links['D2'].value!=links['D3'].value
    assert all(re.search(r'\?share=jh[a-f0-9]{32}\.\d{13}\.[a-f0-9]{64}$',links.cell(i,4).value) for i in (2,3))
    assert links['A3'].value=="'=CMD|fixture"
    with ZipFile(d/'batch.zip') as z:
        assert z.testzip() is None and len(z.namelist())==3
        for f in z.namelist():
            html=z.read(f).decode()
            assert not re.search(r'PRIVATE-NO|fake_1|<em data-qa>|13800000001|\b(scores|tiers|student_id|student_no|band_rates)\b',html)
            if '目录' not in f:assert ('合成甲' in html)!=('=CMD' in html)
    for file,n in [('parent.pdf',2),('batch.pdf',4)]:
        with fitz.open(d/file) as pdf:
            assert len(pdf)==n
            for page in pdf:
                assert round(page.rect.width)==595 and round(page.rect.height)==842
                pix=page.get_pixmap(matrix=fitz.Matrix(.3,.3))
                assert len(set(pix.samples))>50
    print("PASS browser output files. JS XLSX formula and plain text, two unique share links, batch HTML isolation, parent and batch PDFs with 2 and 4 nonblank A4 pages.")

if __name__=='__main__':
    if not __debug__:raise RuntimeError("Enable assertions")
    check_bundle()
    check_export()
    if len(sys.argv)>1:check_browser(Path(sys.argv[1]))
