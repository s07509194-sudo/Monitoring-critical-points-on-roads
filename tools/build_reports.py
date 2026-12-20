#!/usr/bin/env python3
"""يحوّل ملف البلاغات (xlsx) إلى data/reports.json الذي تقرؤه اللوحة.
الاستخدام:  python tools/build_reports.py "البلاغات.xlsx"
يقرأ الورقة التي فيها عمود «التصنيف التخصصي» (الأكبر عددًا إن وُجدت أكثر من ورقة)،
ويحدد القطاع من عمود «الموقع الرئيسي»، وبلاغات «المنطقة المركزية» تُوزَّع على
قطاع أقرب نقطة حرجة (نفس منهج اللوحة بعد إزالة المنطقة المركزية)."""
import sys, json, math, pathlib
import pandas as pd

ROOT = pathlib.Path(__file__).resolve().parent.parent
SECTORS = ['شمال', 'غرب', 'جنوب', 'شرق']            # بنفس ترتيب data/meta.json
MAIN2SEC = {f'قطاع {n}': i for i, n in enumerate(SECTORS)}

src = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'البلاغات.xlsx')
book = pd.ExcelFile(src)
best = None
for name in book.sheet_names:
    for hdr in (0, 1):
        df = book.parse(name, header=hdr)
        if 'التصنيف التخصصي' in df.columns and (best is None or len(df) > len(best)):
            best = df
if best is None:
    sys.exit('لم أجد عمود «التصنيف التخصصي» في أي ورقة')
df = best.dropna(subset=['خط العرض', 'خط الطول']).reset_index(drop=True)

pts = json.load(open(ROOT / 'data/points.json', encoding='utf8'))
def nearest_sector(x, y):
    k = math.cos(y * math.pi / 180)
    return min(pts, key=lambda p: ((p['x'] - x) * k) ** 2 + (p['y'] - y) ** 2)['s']

def clean(v):
    return None if pd.isna(v) or str(v).strip() == '' else str(v).strip()

classes = sorted({clean(v) or 'غير مصنف' for v in df['التصنيف التخصصي']})
rows = []
for i, r in df.iterrows():
    x, y = round(float(r['خط الطول']), 6), round(float(r['خط العرض']), 6)
    main = clean(r['الموقع الرئيسي'])
    s = MAIN2SEC.get(main)
    if s is None:
        s = nearest_sector(x, y)
    imgs = [u for u in str(r['روابط الصور والمرفقات']).split() if u.startswith('http')] \
        if not pd.isna(r['روابط الصور والمرفقات']) else []
    rows.append({
        'i': i + 1, 'y': y, 'x': x, 's': s,
        'c': classes.index(clean(r['التصنيف التخصصي']) or 'غير مصنف'),
        't': str(r['تاريخ الإنشاء'])[:16],
        'm': main, 'z': clean(r['القطاع']),
        'f': clean(r['الموقع الفرعي']), 'k': clean(r['الموقع التخصصي']),
        'im': imgs})
out = ROOT / 'data/reports.json'
json.dump({'classes': classes, 'rows': rows}, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
by = [sum(1 for r in rows if r['s'] == i) for i in range(4)]
print(f'{len(rows)} بلاغ → {out}\nحسب القطاع (شمال، غرب، جنوب، شرق): {by}\nالتصنيفات: {classes}')
