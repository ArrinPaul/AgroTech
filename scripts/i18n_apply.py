"""Applies an i18n spec: replaces hardcoded UI strings in a TSX file with t() calls,
adds the keys to en.ts / hi.ts, and inserts `useTranslation` in each component that uses t().

Spec (JSON): { "file": "pages/X.tsx", "strings": { "English text": ["ns.key", "हिन्दी"] } }
Run from the repo root:  python scripts/i18n_apply.py spec.json
"""
import json, re, sys, os

SRC = 'frontend/src'
EN = f'{SRC}/i18n/locales/en.ts'
HI = f'{SRC}/i18n/locales/hi.ts'


def esc(s):
    return s.replace('\\', '\\\\').replace('"', '\\"')


def load_keys(path):
    s = open(path, encoding='utf8').read()
    return s


def add_key(text, key, value):
    """Insert key (dotted) into the nested object literal of an en/hi file, if absent."""
    parts = key.split('.')
    lines = text.split('\n')
    # find the object path by scanning indentation
    depth_idx = 0
    i = 0
    start = next(n for n, l in enumerate(lines) if l.startswith('export const'))
    i = start + 1
    indent = 2
    path_so_far = []
    for depth, part in enumerate(parts[:-1]):
        # find line "<indent>part: {" at this indent, starting from i, within the current object
        pat = re.compile(r'^' + ' ' * indent + re.escape(part) + r': \{(.*)$')
        found = None
        j = i
        while j < len(lines):
            l = lines[j]
            if re.match(r'^' + ' ' * (indent - 2) + r'\}', l) and j > i:
                break
            if pat.match(l):
                found = j
                break
            j += 1
        if found is None:
            # create the object just before the closing of the current object
            k = i
            while not re.match(r'^' + ' ' * (indent - 2) + r'\}', lines[k]) :
                k += 1
            lines[k:k] = [' ' * indent + part + ': {', ' ' * indent + '},']
            found = k
        m = pat.match(lines[found])
        if m and m.group(1).strip().endswith('},') or (m and m.group(1).strip().endswith('}')):
            raise SystemExit(f'inline object for {part}; not supported')
        i = found + 1
        indent += 2
    leaf = parts[-1]
    # scan the object body for the leaf
    j = i
    close = None
    while j < len(lines):
        l = lines[j]
        if re.match(r'^' + ' ' * (indent - 2) + r'\}', l):
            close = j
            break
        if re.match(r'^' + ' ' * indent + re.escape(leaf) + r':', l):
            return '\n'.join(lines), False
        j += 1
    lines.insert(close, ' ' * indent + f'{leaf}: "{esc(value)}",')
    return '\n'.join(lines), True


def find_component_ranges(s):
    """Return (header_end_idx_of_body_open_brace, body_end_idx) for top-level component functions."""
    ranges = []
    for m in re.finditer(r'^(?:export default |export )?function ([A-Z]\w*)\s*(?:<[^>(]*>)?\s*\(|^(?:export )?const ([A-Z]\w*)\s*(?::[^=]+)?=\s*\(', s, re.M):
        i = m.end() - 1  # at '('
        depth = 0
        j = i
        while j < len(s):
            c = s[j]
            if c == '(':
                depth += 1
            elif c == ')':
                depth -= 1
                if depth == 0:
                    break
            j += 1
        # after ')', skip return type / arrow until '{'
        k = j + 1
        while k < len(s) and s[k] != '{':
            if s[k] == '\n' and re.match(r'\s*\n', s[k:k+3]) and False:
                break
            k += 1
        # arrow with expression body (=> ( ... )) has no '{' directly after =>
        seg = s[j+1:k]
        if '=>' in seg and not seg.strip().endswith('=>'):
            continue
        if '=>' in seg and re.search(r'=>\s*\(', s[j+1:k+1]):
            continue
        # match braces for body
        depth = 0
        e = k
        in_str = None
        while e < len(s):
            c = s[e]
            if in_str:
                if c == '\\':
                    e += 2
                    continue
                if c == in_str:
                    in_str = None
            elif c in '"\'`':
                in_str = c
            elif c == '{':
                depth += 1
            elif c == '}':
                depth -= 1
                if depth == 0:
                    break
            e += 1
        ranges.append((k, e))
    return ranges


def flatten_en(en_text):
    """Map English value -> dotted key for every existing entry (to reuse keys)."""
    out, stack = {}, []
    for line in en_text.split('\n'):
        m = re.match(r'^(\s*)([A-Za-z0-9_]+): \{', line)
        if m:
            indent = len(m.group(1)) // 2
            stack = stack[:indent - 1] + [m.group(2)]
            continue
        m = re.match(r'^(\s*)([A-Za-z0-9_]+): "((?:[^"\\]|\\.)*)",?$', line)
        if m:
            indent = len(m.group(1)) // 2
            keypath = stack[:indent - 1] + [m.group(2)]
            out.setdefault(m.group(3).replace('\\"', '"'), '.'.join(keypath))
    return out


def auto_key(ns, text, taken):
    words = re.findall(r'[A-Za-z0-9]+', text)[:5]
    base = (words[0].lower() + ''.join(w.capitalize() for w in words[1:])) if words else 'text'
    if base[0].isdigit():
        base = 'n' + base
    key = f'{ns}.{base}'
    n = 2
    while key in taken:
        key = f'{ns}.{base}{n}'
        n += 1
    return key


def apply(spec):
    f = f'{SRC}/{spec["file"]}'
    s = open(f, encoding='utf8').read()
    en = open(EN, encoding='utf8').read()
    hi = open(HI, encoding='utf8').read()
    used = 0
    if 'ns' in spec:
        existing = flatten_en(en)
        taken = set(existing.values())
        resolved = {}
        for text, hindi in spec['strings'].items():
            base_text = text[:-1].rstrip() if text.endswith('(') else text
            if base_text in existing:
                resolved[text] = (existing[base_text], hindi)
            else:
                k = auto_key(spec['ns'], base_text, taken)
                taken.add(k)
                resolved[text] = (k, hindi)
        spec['strings'] = resolved
    for text, (key, hindi) in spec['strings'].items():
        t = re.escape(text)
        n = 0
        s, c = re.subn(r'>(\s*)' + t + r'(\s*)<', lambda m: f'>{m.group(1)}{{t("{key}")}}{m.group(2)}<', s)
        n += c
        # text followed by an expression: >Label {value}  or  >Label ({count})
        if text.endswith('('):
            base = re.escape(text[:-1].rstrip())
            s, c = re.subn(r'>(\s*)' + base + r'(\s*\()(?=\{)', lambda m: f'>{m.group(1)}{{t("{key}")}}{m.group(2)}', s)
        else:
            s, c = re.subn(r'>(\s*)' + t + r'(\s*)(?=\{)', lambda m: f'>{m.group(1)}{{t("{key}")}}{m.group(2)}', s)
        n += c
        s, c = re.subn(r'\b(placeholder|title|aria-label|label|alt)="' + t + '"', lambda m: f'{m.group(1)}={{t("{key}")}}', s)
        n += c
        s, c = re.subn(r'addToast\(\s*(["\'`])' + t + r'\1', lambda m: f'addToast(t("{key}")', s)
        n += c
        if n == 0:
            print(f'  ! not found in {spec["file"]}: {text!r}')
            continue
        used += n
        en, a1 = add_key(en, key, text[:-1].rstrip() if text.endswith('(') else text)
        hi, a2 = add_key(hi, key, hindi)
    # insert hooks
    if 't("' in s:
        ranges = find_component_ranges(s)
        inserts = []
        for (open_idx, close_idx) in ranges:
            body = s[open_idx:close_idx]
            if 't("' in body and 'useTranslation()' not in body:
                inserts.append(open_idx)
        for idx in sorted(inserts, reverse=True):
            s = s[:idx + 1] + '\n  const { t } = useTranslation();' + s[idx + 1:]
        if 'useTranslation' not in s.split('\n\n')[0] and 'from "react-i18next"' not in s:
            s = 'import { useTranslation } from "react-i18next";\n' + s
    open(f, 'w', encoding='utf8').write(s)
    open(EN, 'w', encoding='utf8').write(en)
    open(HI, 'w', encoding='utf8').write(hi)
    print(f'{spec["file"]}: replaced {used} occurrences, {len(spec["strings"])} strings')


if __name__ == '__main__':
    for p in sys.argv[1:]:
        apply(json.load(open(p, encoding='utf8')))
