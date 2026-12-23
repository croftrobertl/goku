#!/usr/bin/env python3
"""Builds data/everyday.json: friendly names for everyday foods, each pointing at one USDA food.
Usage: python3 -I tools/build-everyday.py   (run from the goku folder, after build-foods.py)
Each line of tools/everyday-foods.txt is "name | words | serving". Every comma-separated phrase in
"words" must appear in the USDA name; survey foods (as eaten) win over SR Legacy, then the shortest
name. The chosen serving moves to the front. Every match is printed so it can be checked by eye.
2.46: servings that say "yields" (1 oz raw or in shell yields this much to eat) are dropped, because a typed
"12 oz" landed on them; "1 cup=123" sets a serving's weight from another USDA row named beside it in the list;
and serving labels are put in plain words (no NFS or NLEA, "1 container (6 oz)")."""
import json, re, sys

def tidy(label):
    s = re.sub(r',? \(?(?:NFS|NS as to \w+)\)?', '', label)
    s = s.replace(' (1 NLEA serving)', '').replace('NLEA serving', 'serving').replace('Guideline amount', 'Usual amount')
    s = re.sub(r'^1 ([\d.]+ (?:fl )?oz) (\w+)$', r'1 \2 (\1)', s)       # "1 6 oz container"
    s = re.sub(r'^1 serving (\d[\d/.]* \w+)$', r'1 serving (\1)', s)     # "1 serving 1/4 cup"
    s = re.sub(r'^1 100 calorie package$', '1 package (100 calories)', s)
    for dec, frac in (('0.5', '1/2'), ('0.33', '1/3'), ('0.25', '1/4')):
        if s.startswith(dec + ' '): s = frac + s[len(dec):]
    parts = re.split(r'(?<=[A-Za-z]) ?/ ?(?=[A-Za-z])', s)                # "1 fun/snack size"; inch sizes like 7-7/8" stay
    return parts[0] if len(parts) == 1 else ', '.join(parts[:-1]) + ' or ' + parts[-1]

foods = json.load(open('data/foods.json', encoding='utf-8'))['foods']
generic = [f for f in foods if f[12] in ('fndds', 'sr', 'fdn')]
out, missing, hide = [], [], []
for line in open('tools/everyday-foods.txt', encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#'): continue
    if line.startswith('also hide |'):  # another USDA copy of a food above (2.8.2)
        hide.append(line.split('|', 1)[1].strip().lstrip('=').strip()); continue
    name, words, serving, *drop = [x.strip() for x in line.split('|')]
    drop = [d.strip().lower() for d in (drop[0].split(',') if drop else []) if d.strip()]
    exact = words.startswith('=') and words[1:].strip().lower()
    phrases = [p.strip().lower() for p in words.split(',') if p.strip()]
    def ok(f):
        n = f[0].lower()
        if exact: return n == exact
        return all(re.search(r'(^|[^a-z])' + re.escape(p) + r'($|[^a-z])', n) for p in phrases)
    cands = sorted((f for f in generic if ok(f)), key=lambda f: (f[12] != 'fndds', len(f[0])))
    if not cands:
        missing.append(name); continue
    f = list(cands[0])
    ps = [p for p in f[10].split(';') if p and p.split('|')[0].lower() not in drop and not re.search(r'\byields\b', p.split('|')[0])]
    if '~' in serving:  # "1 cup (8 fl oz)~1 fl oz (NFS)*8": a new serving made from a listed one
        label, rest = serving.split('~'); base, times = rest.rsplit('*', 1)
        src = next((p for p in ps if p.split('|')[0] == base), None)
        if src: ps.insert(0, f"{label}|{round(float(src.split('|')[1]) * float(times), 1)}"); serving = label
    elif '=' in serving:  # "1 cup=123": this serving's weight in grams, from the USDA row named in the list
        label, grams = serving.rsplit('=', 1)
        ps = [f'{label}|{float(grams)}'] + [p for p in ps if p.split('|')[0] != label]; serving = label
    pick = next((p for p in ps if p.split('|')[0].lower().startswith(serving.lower())), None)
    if not pick: print(f'  ! no serving starting "{serving}" for {name}: {[p.split("|")[0] for p in ps]}')
    if pick: ps.remove(pick); ps.insert(0, pick)
    seen = set(); ps = [f"{tidy(p.split('|')[0])}|{p.split('|')[1]}" for p in ps]
    ps = [p for p in ps if not (p.split('|')[0] in seen or seen.add(p.split('|')[0]))]  # "1 cup" and "1 cup, NFS" are one serving now
    f[10] = ';'.join(ps)
    print(f'{name:38} <- {f[0][:60]:60} [{f[12]}] {f[2]} kcal/100g | first serving: {ps[0] if ps else "100 g"}')
    hide.append(f[0])  # the copied USDA food, so search doesn't list it twice (2.8.2)
    f[0], f[1], f[12] = name, '', 'common'
    out.append(f)
# The last item is {'hide': [USDA names]}, read by loadFoods, not a food.
json.dump(out + [{'hide': sorted(set(hide))}], open('data/everyday.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'\n{len(out)} everyday foods; not matched: {missing}', file=sys.stderr)
