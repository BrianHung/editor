import re, subprocess, sys, os
names = [l.split() for l in open('zero-loc.txt')]
skip_decl = {'send','outdentList','hideReview'}
decl_files = {}
for f, l, n in names:
    decl_files.setdefault(f, []).append(n)
# 1. declarations
for f, ns in decl_files.items():
    s = open(f).read()
    for n in ns:
        if n in skip_decl: continue
        s2 = re.sub(r'export const %s = \(\): Command => ' % n, 'export const %s: Command = ' % n, s)
        if s2 == s:
            s2 = re.sub(r'export const %s = \(\) => ' % n, 'export const %s: Command = ' % n, s)
        if s2 == s:
            print('NO DECL MATCH', f, n); continue
        s = s2
    if 'Command' in s and not re.search(r'\bCommand\b[^;]*from "prosemirror-state"', s) and not re.search(r'import[^;]*\btype Command\b', s) and not re.search(r'import \{[^}]*\bCommand\b', s):
        print('NEEDS Command import', f)
    open(f, 'w').write(s)
# 2. call sites
allnames = [n for _, _, n in names if n != 'send']
files = subprocess.check_output(['git', 'ls-files', 'packages', 'apps', 'docs', '.changeset', 'README.md', 'DESIGN.md', 'CHANGELOG.md']).decode().split('\n')
files = [x for x in files if re.search(r'\.(ts|tsx|md|mdx|json)$', x) and os.path.exists(x) and 'public/r/' not in x]
changed = 0
for f in files:
    s = open(f).read()
    orig = s
    code = re.search(r'\.(ts|tsx)$', f)
    for n in allnames:
        pat = r'(?<![.\w])%s\(\)' % n
        if not re.search(pat, s): continue
        if code and not (re.search(r'\b%s\b' % n, ''.join(re.findall(r'import[^;]*?;', s, re.S))) or f in decl_files and n in decl_files[f]):
            print('SKIP (not imported)', f, n); continue
        s = re.sub(pat, n, s)
    if s != orig:
        open(f, 'w').write(s); changed += 1
print('changed', changed)
