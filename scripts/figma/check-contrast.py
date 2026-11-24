import json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
roles={v['name']:v for v in json.loads((root/'docs/design-system/figma-theme-resolved.json').read_text())['roles']}
out={}
def lum(c):
    a=[c[k]/12.92 if c[k]<=.04045 else ((c[k]+.055)/1.055)**2.4 for k in ('r','g','b')]
    return sum(k*v for k,v in zip([.2126,.7152,.0722],a))
for mode,name in [('6:6','Dark'),('6:7','Light')]:
    def get(role):return roles['Theme/color/'+role]['values'][mode]
    checks=[]
    for fg,bg in [('text','bg'),('muted','bg'),('subtle','bg'),('text','surface'),('accent-ink','accent'),('accent-ink','accent-hover'),('accent-ink','accent-press'),('accent-ink','danger-fill'),('connection','connection-surface'),('success','bg'),('draft','bg'),('pending','bg')]:
        a,b=sorted([lum(get(fg)),lum(get(bg))])
        checks.append({'foreground':fg,'background':bg,'ratio':round((b+.05)/(a+.05),2)})
    out[name]=checks
(root/'docs/design-system/contrast-check.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out,indent=2))
