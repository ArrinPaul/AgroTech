import re,sys,pathlib
fam={'green':'success','emerald':'success','lime':'success','teal':'success',
'red':'danger','amber':'warning','yellow':'warning','orange':'warning',
'blue':'info','sky':'info','cyan':'info','indigo':'info','purple':'info','violet':'info',
'gray':'n','slate':'n','zinc':'n','neutral':'n'}
names='|'.join(fam)
pat=re.compile(r'(?<![\w-])((?:dark:)?(?:(?:hover|focus):)*(?:dark:)?(?:(?:hover|focus):)*)(bg|text|border|ring|from|to|divide)-('+names+r')-(\d+)(?:/(\d+))?(?![\w-])')
def sub(m):
    pre,kind,f,shade,_=m.groups(); shade=int(shade)
    if 'dark:' in pre: return ''   # tokens already switch in dark mode
    role=fam[f]
    if role=='n':
        if kind=='bg': v='--surface-subtle' if shade<=200 else '--surface-hover'
        elif kind=='text': v='--text-muted' if shade<=500 and shade>=300 or shade<300 else '--text-secondary'
        else: v='--border'
        if kind=='text' and shade>=800: v='--text-primary'
        if kind=='text' and shade in(300,400,500): v='--text-muted'
        if kind=='text' and shade in(600,700): v='--text-secondary'
    else:
        if kind=='bg': v=f'--status-{role}-bg' if shade<500 or _ else ('--accent' if role=='info' else f'--status-{role}-text')
        elif kind=='text': v=f'--status-{role}-text'
        elif kind in('border','divide'): v=f'--status-{role}-border'
        elif kind=='ring': v='--border-focus' if shade>=500 else f'--status-{role}-border'
        else: v=f'--status-{role}-bg'
        if kind=='bg' and shade>=600 and not _ and 'hover:' in pre: v='--accent-hover'
    return f'{pre}{kind}-[var({v})]'
tot=0
for p in pathlib.Path('src').rglob('*.tsx'):
    s=p.read_text(encoding='utf8'); n,c=pat.subn(sub,s)
    n=re.sub(r' {2,}(?=[">`\'])',' ',n) if False else n
    n=re.sub(r'(className=(?:"|\{`)[^"`]*?)  +',r'\1 ',n)
    if n!=s: p.write_text(n,encoding='utf8'); tot+=c
print(tot)
