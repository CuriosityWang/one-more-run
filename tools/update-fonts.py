"""Rebuild committed Web fonts from their TTF subsets.

Use python3 -m pip install 'fonttools[woff]'. Pass the full Noto Serif SC
variable font as an argument when the game needs additional characters.
Normal npm installs/builds only read the already compressed files.
"""
from pathlib import Path
import argparse
import re
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
art = root / 'src/art'
files = [root / 'index.html', *(root / 'src').glob('*.ts')]
text = '\n'.join(re.sub(r'//[^\n]*', '', p.read_text(encoding='utf-8')) for p in files)
required = {ord(c) for c in re.findall(r'[\u3400-\u9fff\u2190-\u21ff·…「」？！‘’“”，。、￥—]', text)}
required.update(range(32, 127))
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('serif', nargs='?', type=Path)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()

if args.serif and not args.check:
    chars = required | TTFont(art / 'serif.ttf').getBestCmap().keys()
    font = TTFont(args.serif, recalcTimestamp=False)
    if 'Noto Serif SC' not in font['name'].getDebugName(1):
        raise ValueError('Expected Noto Serif SC')
    omitted = chars - font.getBestCmap().keys()
    if omitted:
        raise ValueError('Missing ' + ''.join(map(chr, sorted(omitted))))
    options = subset.Options()
    options.hinting = False
    extract = subset.Subsetter(options=options)
    extract.populate(unicodes=chars)
    extract.subset(font)
    font.save(art / 'serif.ttf')

for name in ['brush', 'serif']:
    source = TTFont(art / (name + '.ttf'), recalcTimestamp=False)
    target = art / (name + '.woff2')
    if not args.check:
        source.flavor = 'woff2'
        source.save(target)
    web = TTFont(target)
    if web.getBestCmap() != source.getBestCmap():
        raise ValueError(name + ' character map changed')
    if name == 'serif':
        missing = required - web.getBestCmap().keys()
        if missing:
            raise ValueError('Missing ' + ''.join(map(chr, sorted(missing))))
        if web['fvar'].axes[0].axisTag != 'wght':
            raise ValueError('Missing variable font weight')
    print(name, len(web.getBestCmap()), 'codepoints', target.stat().st_size, 'bytes')
