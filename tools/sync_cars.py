"""Copy car mesh data and specs from a local Slideways checkout into cars/<id>.json.
Usage: python3 -I tools/sync_cars.py /path/to/Slideways [car_id ...]   (default: truena)"""
import json, re, sys, os, subprocess
src, ids = sys.argv[1], sys.argv[2:] or ['truena']
models = ''.join(open(os.path.join(src, 'src/game', f)).read() for f in sorted(os.listdir(os.path.join(src, 'src/game'))) if f.startswith('01_car_models'))
cars = open(os.path.join(src, 'src/game/cars.js')).read()
CREDITS = {'truena': '"Toyota Corolla AE86 Trueno" by Lexyc16, CC BY 4.0, simplified for Slideways',
           'ar32': '"Low poly Nissan Skyline GT-R VIII (R32)" by W1ZZERZ, CC BY 4.0, simplified for Slideways',
           '51l80': '"Nissan Sil80 (NIGHTRIDE.pl)" by Kr8ndall, CC BY 4.0, simplified for Slideways',
           'x7': '"Mazda RX7 Stylised" by SheldonJ99, CC BY 4.0, adapted for Slideways',
           'x5': '"TOON Japan : Mazda MX5 Miata" by LePoint_BAT, CC BY 4.0, simplified for Slideways',
           'bunny': '"Subaru-BRZ" by Sxi.Sai, CC BY 4.0, simplified for Slideways',
           'escort': '"1973 Ford Escort RS1600" by supercarmodels, CC BY 4.0, simplified for Slideways',
           'evo6': '"Mitsubishi Lancer Evolution 6 (www.vecarz.com)" by vecarz, CC BY 4.0, simplified for Slideways',
           'm140': '"2018 BMW M140i" by Ddiaz Design, CC BY 4.0, simplified for Slideways',
           'c6': '"Corvette C6 zr1" by Black Snow, CC BY 4.0, simplified for Slideways', 'police': '"2001 Toyota Crown Comfort [S10]" by Kucing Garage, CC BY 4.0, adapted for Slideways'}
# every car in the game (python3 -I tools/sync_cars.py /path/to/Slideways all)
if ids == ['all']: ids = re.findall(r"^  '([a-z0-9_]+)':\s*\{", cars, re.M)
for cid in ids:
    if cid == 'police':   # the Pursuit police interceptor (v0.7): its spec lives in the Pursuit code, not cars.js
        cars = open(os.path.join(src, 'src/game/13_pursuit.js')).read()
        m = re.search(r"const POLICE = \{", cars); blk = cars[m.start():m.start() + 600]
    else:
        cars = open(os.path.join(src, 'src/game/cars.js')).read()
        m = re.search(r"'%s':\s*\{" % cid, cars)
        end = re.search(r"\n  '[\w]+':\s*\{", cars[m.end():]); blk = cars[m.start():m.end() + (end.start() if end else 4000)]
    kit = re.search(r"\bkit:\s*\{\s*part:\s*'(\w+)',\s*model:\s*'(\w+)',\s*name:\s*'([^']*)'\s*\}", blk)   # v0.95 a body kit (visual only)
    mdl = re.findall(r"\bmodel:\s*'(\w+)'", blk[:kit.start()] if kit else blk)[-1]   # the mesh key (the first model: is the display name; v0.95 not the kit's)
    data = json.loads(re.search(r'const MODEL_%s = (\{.*?\});[^\n]*\n' % mdl.upper(), models).group(1))
    spec = {}
    block = cars[m.start():m.end() + 2000]
    for k in ['name', 'wheelbase', 'length', 'width', 'height', 'wheelRadius', 'wheelWidth', 'spokes', 'paint', 'paint2', 'wheel', 'lip', 'popups']:
        v = re.search(r"\b%s:\s*('[^']*'|0x[0-9a-fA-F]+|[\d.]+|true|false)" % k, block)
        if v:
            s = v.group(1)
            spec[k] = s.strip("'") if s.startswith("'") else int(s, 16) if s.startswith('0x') else s == 'true' if s in ('true', 'false') else float(s)
    spec['awd'] = bool(re.search(r"\bawd:\s*true", blk))   # v0.95 AWD cars lay tyre marks with all four wheels (only this car's own block)
    ws = re.search(r"wheelSize:\s*(\d+)", block); rs = re.search(r"rimStyle:\s*'(\w+)'", block)
    spec['wheelSize'] = int(ws.group(1)) if ws else 17
    spec['rimStyle'] = rs.group(1) if rs else 'drift6'
    # the garage wheel (tyre + rim + caliper + outline), built by Slideways' own wheel code
    js = open(os.path.join(src, 'tools/wheels/wheels.js')).read() + '''
const d = wheelData(%r, %r, %r, %d, 0, %d), b = (a) => a ? Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64') : null;
const o = {}; for (const k of ['wheel', 'caliper', 'outline']) if (d[k]) o[k] = { pos: b(d[k].pos), col: b(d[k].col), idx: b(d[k].idx), i32: d[k].idx instanceof Uint32Array };
process.stdout.write(JSON.stringify(o));''' % (spec['rimStyle'], spec['wheelRadius'], spec['wheelWidth'], spec['wheelSize'], spec['wheel'])
    wheel = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
    # v0.8 the car's built-in handling (RC drive in the garage runs the game's own physics with it; its engine note and gearbox for the sound)
    h = re.search(r"\bhandling:\s*(\{[^{}]*\})", blk)
    handling = json.loads(subprocess.run(['node', '-e', 'process.stdout.write(JSON.stringify(%s))' % h.group(1)], capture_output=True, text=True, check=True).stdout) if h else None
    out = {'id': cid, 'wheel': wheel, 'spec': spec, 'credit': CREDITS.get(cid, ''), 'model': data}
    if handling: out['handling'] = handling
    if kit:   # v0.95 the body kit's model, fitted when the signed-in player has it on (garage body[car] == 'kit' and the part owned)
        out['kit'] = {'part': kit.group(1), 'name': kit.group(3), 'model': json.loads(re.search(r'const MODEL_%s = (\{.*?\});[^\n]*\n' % kit.group(2).upper(), models).group(1))}
    json.dump(out, open('cars/%s.json' % cid, 'w'), separators=(',', ':'))
    print(cid, spec, os.path.getsize('cars/%s.json' % cid))

# v0.95 the game's wheel builder for the browser (any style, size and colour from the player's garage): lib/wheels.js
open('lib/wheels.js', 'w').write('// Copied from the Slideways repo (tools/wheels/wheels.js) by tools/sync_cars.py: do not edit here.\n'
    + open(os.path.join(src, 'tools/wheels/wheels.js')).read() + '\nexport { wheelData, WHEEL_STYLES, DEFAULT_WHEEL };\n')

# v0.85 the garage's car picker: every drivable car (one with handling), by name
import glob
idx = []
for f in sorted(glob.glob('cars/*.json')):
    if os.path.basename(f) == 'index.json': continue
    d = json.load(open(f))
    if d.get('handling'): idx.append({'id': d['id'], 'name': d['spec'].get('name', d['id'])})
idx.sort(key=lambda c: (c['id'] != 'truena', c['name']))
json.dump(idx, open('cars/index.json', 'w'), indent=1)
print('cars/index.json', len(idx))
