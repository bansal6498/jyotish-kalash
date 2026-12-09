"""Builds the gzipped place files the API seeds from GeoNames (https://www.geonames.org, CC BY 4.0).

  python build_places.py india <src> places-in.tsv.gz     # from IN.zip (every Indian place)
  python build_places.py world <src> places-world.tsv.gz  # from cities1000.zip (places of 1000+ people, India left out)

<src> holds the unzipped dump files plus admin1CodesASCII.txt, admin2Codes.txt and countryInfo.txt.
"""
import csv, gzip, io, sys
from datetime import date
from zoneinfo import ZoneInfo

csv.field_size_limit(10**9)
SKIP_FEATURES = ('PPLQ', 'PPLH', 'PPLW')  # abandoned, historical, destroyed


def read_tsv(path):
    return csv.reader(open(path, encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE)


def load(path, prefix=''):
    return {r[0]: r[2] if len(r) > 2 and r[2] else r[1] for r in read_tsv(path) if r and r[0].startswith(prefix)}


def countries(src):
    return {r[0]: r[4] for r in read_tsv(f'{src}/countryInfo.txt') if r and not r[0].startswith('#')}


def clean(s):
    return s.replace('\t', ' ').strip()


def valid_zone(tz):
    try:
        ZoneInfo(tz)
        return True
    except Exception:
        return False


def place_rows(path, states, districts, keep):
    for r in read_tsv(path):
        if r[6] != 'P' or r[7] in SKIP_FEATURES or not keep(r[8]) or not valid_zone(r[17]):
            continue
        cc = r[8]
        state = states.get(f'{cc}.{r[10]}', '')
        district = districts.get(f'{cc}.{r[10]}.{r[11]}', '') if r[11] else ''
        name = clean(r[1])
        yield (int(r[0]), name, clean(r[2]) or name, district, state, cc,
               f'{float(r[4]):.5f}', f'{float(r[5]):.5f}', int(r[14] or 0), r[7], r[17])


def write(out, source, header, rows):
    with open(out, 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0, filename='') as gz, \
            io.TextIOWrapper(gz, encoding='utf-8', newline='\n') as f:
        f.write(f'# GeoNames (https://www.geonames.org) CC BY 4.0. Built from {source} of {date.today().isoformat()}.\n')
        f.write('\t'.join(header) + '\n')
        for r in rows:
            f.write('\t'.join(map(str, r)) + '\n')


def main(mode, src, out):
    if mode == 'india':
        states, districts = load(f'{src}/admin1CodesASCII.txt', 'IN.'), load(f'{src}/admin2Codes.txt', 'IN.')
        rows = sorted(place_rows(f'{src}/IN.txt', states, districts, lambda cc: cc == 'IN'))
        # Country is always India here: drop the country code column to keep the file as it was.
        rows = [r[:5] + r[6:] for r in rows]
        header = ['geonameId', 'name', 'asciiName', 'district', 'state',
                  'latitude', 'longitude', 'population', 'featureCode', 'timeZone']
        write(out, 'IN.zip, admin1CodesASCII.txt, admin2Codes.txt', header, rows)
    elif mode == 'world':
        names = countries(src)
        states, districts = load(f'{src}/admin1CodesASCII.txt'), load(f'{src}/admin2Codes.txt')
        rows = sorted(place_rows(f'{src}/cities1000.txt', states, districts, lambda cc: cc != 'IN' and cc in names))
        rows = [r[:6] + (names[r[5]],) + r[6:] for r in rows]
        header = ['geonameId', 'name', 'asciiName', 'district', 'state', 'countryCode', 'country',
                  'latitude', 'longitude', 'population', 'featureCode', 'timeZone']
        write(out, 'cities1000.zip, admin1CodesASCII.txt, admin2Codes.txt, countryInfo.txt', header, rows)
    else:
        sys.exit(__doc__)
    print(len(rows), 'rows')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
