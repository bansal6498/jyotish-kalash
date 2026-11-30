import csv, gzip, sys
csv.field_size_limit(10**9)
src, out = sys.argv[1], sys.argv[2]
def load(path, prefix):
    m = {}
    for r in csv.reader(open(path, encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
        if r and r[0].startswith(prefix): m[r[0]] = r[2]
    return m
states = load(f'{src}/admin1CodesASCII.txt', 'IN.')
districts = load(f'{src}/admin2Codes.txt', 'IN.')
rows = []
for r in csv.reader(open(f'{src}/IN.txt', encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
    if r[6] != 'P' or r[7] in ('PPLQ', 'PPLH', 'PPLW'): continue
    clean = lambda s: s.replace('\t', ' ').strip()
    state = states.get(f'IN.{r[10]}', '')
    district = districts.get(f'IN.{r[10]}.{r[11]}', '') if r[11] else ''
    rows.append((int(r[0]), clean(r[1]), clean(r[2]), district, state,
                 f'{float(r[4]):.5f}', f'{float(r[5]):.5f}', int(r[14] or 0), r[7], r[17]))
rows.sort()
import io
with open(out, 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0, filename='') as gz, io.TextIOWrapper(gz, encoding='utf-8', newline='\n') as f:
    f.write('# GeoNames (https://www.geonames.org) CC BY 4.0. Built from IN.zip, admin1CodesASCII.txt, admin2Codes.txt of 2026-11-30.\n')
    f.write('geonameId\tname\tasciiName\tdistrict\tstate\tlatitude\tlongitude\tpopulation\tfeatureCode\ttimeZone\n')
    for r in rows: f.write('\t'.join(map(str, r)) + '\n')
print(len(rows), 'rows; missing state', sum(1 for r in rows if not r[4]), '; missing district', sum(1 for r in rows if not r[3]))
