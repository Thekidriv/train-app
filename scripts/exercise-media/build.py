#!/usr/bin/env python3
"""Builds the bundled exercise photos and their metadata.

Reads sources.json (app exercise name -> free-exercise-db entry), downloads the
start/end position photos, and writes:

  public/exercises/<slug>-0.webp, -1.webp   600x400 hero frames
  public/exercises/<slug>-t.webp            144x144 list thumbnail
  src/data/exerciseMedia.json               photo slug, frames, muscles, equipment
  src/data/exerciseSteps.json               how-to steps (loaded on demand)

Photos and text come from https://github.com/yuhonas/free-exercise-db, which is
released into the public domain (Unlicense).

Usage:  python3 scripts/exercise-media/build.py [cache_dir]
Needs:  Pillow, network access to raw.githubusercontent.com
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request

from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.cache')
BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/'
OUT_IMG = os.path.join(ROOT, 'public', 'exercises')
OUT_DATA = os.path.join(ROOT, 'src', 'data')
HERO = (600, 400)
THUMB = 144


def fetch(rel):
    path = os.path.join(CACHE, rel.replace('/', '__'))
    if not (os.path.exists(path) and os.path.getsize(path) > 1000):
        os.makedirs(CACHE, exist_ok=True)
        urllib.request.urlretrieve(BASE + urllib.parse.quote(rel), path)
    return path


def slugify(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def hero(im):
    """Fit any source onto a 3:2 canvas. Portrait shots sit over a blurred,
    darkened copy of themselves instead of being cropped to a sliver."""
    w, h = HERO
    if im.width / im.height >= 1.3:
        scale = max(w / im.width, h / im.height)
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        left, top = (im.width - w) // 2, (im.height - h) // 2
        return im.crop((left, top, left + w, top + h))
    bg = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    top = (bg.height - h) // 2
    bg = bg.crop((0, top, w, top + h)).filter(ImageFilter.GaussianBlur(18)).point(lambda p: p * 0.45)
    fg = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    bg.paste(fg, ((w - fg.width) // 2, 0))
    return bg


def thumb(im):
    side = min(im.width, im.height)
    left = (im.width - side) // 2
    top = (im.height - side) // 2 if im.width >= im.height else (im.height - side) // 3
    return im.crop((left, top, left + side, top + side)).resize((THUMB, THUMB), Image.LANCZOS)


def main():
    src = json.load(open(os.path.join(HERE, 'sources.json')))
    db = {e['name']: e for e in json.load(open(fetch('dist/exercises.json')))}
    os.makedirs(OUT_IMG, exist_ok=True)
    os.makedirs(OUT_DATA, exist_ok=True)
    media, steps, done = {}, {}, set()

    for name, spec in src['photos'].items():
        entry = db[spec['db']]
        slug = slugify(spec['db'])
        still = spec.get('still')
        frames = [still] if still is not None else [0, 1]
        if slug not in done:
            images = [Image.open(fetch('exercises/' + rel)).convert('RGB') for rel in entry['images']]
            for i in frames:
                hero(images[i]).save(os.path.join(OUT_IMG, f'{slug}-{i}.webp'), 'WEBP', quality=70, method=6)
            thumb(images[frames[0]]).save(os.path.join(OUT_IMG, f'{slug}-t.webp'), 'WEBP', quality=72, method=6)
            done.add(slug)
        media[name] = {
            'img': slug,
            'frames': frames,
            'primary': entry['primaryMuscles'],
            'secondary': entry['secondaryMuscles'],
            'equipment': entry['equipment'] or 'other',
        }
        steps[name] = entry['instructions']

    for name, spec in src['manual'].items():
        media[name] = {
            'img': None, 'frames': [],
            'primary': spec['primary'], 'secondary': spec['secondary'],
            'equipment': spec['equipment'],
        }
        steps[name] = spec['steps']

    dump = dict(ensure_ascii=False, sort_keys=True)
    json.dump(media, open(os.path.join(OUT_DATA, 'exerciseMedia.json'), 'w'), indent=0, **dump)
    json.dump(steps, open(os.path.join(OUT_DATA, 'exerciseSteps.json'), 'w'), indent=0, **dump)
    size = sum(os.path.getsize(os.path.join(OUT_IMG, f)) for f in os.listdir(OUT_IMG))
    print(f'{len(media)} exercises, {len(done)} photo sets, {size / 1e6:.1f} MB in public/exercises')


if __name__ == '__main__':
    main()
