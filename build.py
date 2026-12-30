"""Build the offline editor. Add --assets to fetch and verify the fast models."""
from pathlib import Path
import argparse
import hashlib
import json
import urllib.request

root = Path(__file__).resolve().parent
src = root / 'src'


def read(name):
    return (src / name).read_text(encoding='utf-8-sig')


def write(name, text):
    (root / name).write_text(text, encoding='utf-8', newline='\n')


def install_assets(manifest):
    target = root / 'engine' / 'fast-local'
    target.mkdir(exist_ok=True, parents=True)
    for name, meta in manifest.items():
        dest = target / name
        if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() == meta['sha256']:
            continue
        with urllib.request.urlopen(meta['url'], timeout=90) as response:
            data = response.read(meta['size'] + 1)
        if len(data) != meta['size'] or hashlib.sha256(data).hexdigest() != meta['sha256']:
            raise ValueError('Checksum mismatch for ' + name)
        dest.write_bytes(data)


def build(assets=False):
    manifest = json.loads(read('assets.json'))
    sizes = {name: meta['size'] for name, meta in manifest.items()}
    if assets:
        install_assets(manifest)
    worker = '\n'.join(read(f) for f in ('engine.js', 'bridge.js', 'quick-core.js'))
    write('quick.js', 'window.makeFastMT=(()=>{\n' + worker.replace('MODEL_SIZES', json.dumps(sizes)))
    page = read('index.html').replace('/*CSS*/', read('style.css'))
    icons = json.dumps(json.loads(read('icons.json')), ensure_ascii=False)
    common = '\n'.join(read(k + '.js') for k in ('io', 'app', 'delta', 'ai', 'files'))
    common = common.replace('/*ICONS*/{}', icons)
    vendor = read('jszip.js') + '\n' + read('diff-match-patch.js').split('// The following export')[0]
    page = page.replace('/*VENDORS*/', vendor.replace('</script', r'<\/script'))
    for name, start, test in [('Parallel', 'start.js', 'false'), ('Speed', 'speedcheck.js', 'true')]:
        code = 'const speedTest=' + test + ';\n' + common + '\n' + read(start)
        output = page.replace('/*APP*/', code.replace('</script', r'<\/script'))
        if name == 'Speed':
            output = output.replace('</head>', '<style>' + read('speed.css') + '</style></head>')
            output = output.replace('<title>译稿 · Parallel</title>', '<title>同步测速 · 译稿</title>')
        write(name + '.html', output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--assets', action='store_true')
    build(parser.parse_args().assets)
