#!/usr/bin/env python3
"""Line coverage of one assembly from one or more Cobertura files (merged), overall and per top-level folder.

Usage: coverage-summary.py JyotishKalash.Application unit.cobertura.xml integration.cobertura.xml
"""
import sys, xml.etree.ElementTree as ET, collections, re
assembly = sys.argv[1]; files = sys.argv[2:]
lines = collections.defaultdict(dict)  # filename -> line -> covered
for f in files:
    root = ET.parse(f).getroot()
    for pkg in root.iter('package'):
        if pkg.get('name') != assembly: continue
        for cls in pkg.iter('class'):
            fn = cls.get('filename')
            if fn.endswith('.g.cs') or '/obj/' in fn: continue
            for ln in cls.iter('line'):
                n = int(ln.get('number')); hit = int(ln.get('hits')) > 0
                lines[fn][n] = lines[fn].get(n, False) or hit
by = collections.defaultdict(lambda: [0, 0])
tot = [0, 0]
for fn, ls in lines.items():
    m = re.search(assembly.replace('.', r'\.') + r'/([^/]+)/', fn)
    folder = m.group(1) if m else '(root)'
    c = sum(ls.values()); t = len(ls)
    by[folder][0] += c; by[folder][1] += t; tot[0] += c; tot[1] += t
for k, (c, t) in sorted(by.items()):
    print(f'{k:20} {c:6}/{t:<6} {100*c/t:5.1f}%')
print(f'{"TOTAL":20} {tot[0]:6}/{tot[1]:<6} {100*tot[0]/tot[1]:5.1f}%')
