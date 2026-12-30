"""Rebuild the offline page with Python 3.10+ and the bundled dependencies."""
from pathlib import Path
import json

root = Path(__file__).resolve().parent
src = root / 'src'


def read(name):
    return (src / name).read_text(encoding='utf-8-sig')


def build():
    page = read('index.html').replace('/*CSS*/', read('style.css'))
    icons = json.dumps(json.loads(read('icons.json')), ensure_ascii=False)
    app = '\n'.join(read(k + '.js') for k in ('io', 'app', 'delta', 'ai', 'files'))
    app = app.replace('/*ICONS*/{}', icons)
    vendor = read('jszip.js') + '\n' + read('diff-match-patch.js').split('// The following export')[0]
    for marker, code in [('/*VENDORS*/', vendor), ('/*APP*/', app)]:
        page = page.replace(marker, code.replace('</script', r'<\/script'))
    (root / 'Parallel.html').write_text(page, encoding='utf-8', newline='\n')


if __name__ == '__main__':
    build()
