import json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
inv=json.loads((root/'docs/design-system/cms-inventory.json').read_text())
state=json.loads((root/'docs/design-system/figma-state.json').read_text())
exports={name: row['path'] for row in inv['sourceModuleInventory'] for name in row['exports']}
aliases={'IconButton/Bare':'BareIconButton','IconButton/Raised':'IconButton','Switch':'Toggle','Search':'SearchInput','Field':'FormField','Status':'StatusBadge','Tag':'TagInput','Tab':'WorkspaceTabs','ReferenceRow':'MultiReferenceControl','RepeatedObjects':'StructuredControl','ObjectCard':'StructuredControl','VideoCard':'VideoControl','FileCard':'FileControl','Relations':'RecordRelations','SidebarItem':'CollectionSidebar','RecordsToolbar':'Root','RecordListHeader':'RecordListPane','RecordListRow':'RecordListPane','TableHeader':'RecordTable','TableRow':'RecordTable','ItemDetails':'Details','EditorHeader':'Header','EditorFooter':'Footer','SegmentedSwitch':'LinkControl','SlugField':'FieldControl','SiteSettingsSidebar':'SiteSettingsView','PageSettingsSidebar':'PageList','MenuItem':'Menu','ContextMenu':'Menu','Notice':'Alerts','Toast':'ToastProvider','EmptyState':'RecordTable','LoadingState':'Loading'}
rows=[]
for key,node in state['components'].items():
    code=aliases.get(key,aliases.get(key.split('/')[0],key.split('/')[0]));note=''
    if key.startswith('Icon/'):
        code=key.split('/')[1];source='lucide-react';note='Dependency SVG geometry.'
        if code=='Brand':code='Logo';source=exports[code];note='Exact supplied SVG mark.'
    elif key=='Brand/Wordmark':code='Wordmark';source='https://github.com/Three-Acts/three-acts-web/blob/main/src/components/brand/wordmark.astro';note='Exact supplied SVG wordmark.'
    else:
        source=exports.get(code)
        if key=='RecordsToolbar':source='apps/cms/src/components/workspace/records-toolbar.tsx';code='RecordsToolbar.Root'
        if key in ['EditorHeader','EditorFooter']:source='apps/cms/src/components/editor/record-editor-layout.tsx';code='EditorLayout.'+('Header' if key=='EditorHeader' else 'Footer')
        if code=='Menu':source='@base-ui/react/menu';note='Composed menu anatomy, not a separate application export.'
        if key.split('/')[0] in ['ObjectCard','RepeatedObjects','ReferenceRow','TableHeader','TableRow','SidebarItem','RecordListHeader','RecordListRow','ItemDetails','SiteSettingsSidebar']:note='Internal anatomy/composition of the named source component.'
    if not source:raise RuntimeError(f'No source for {key} / {code}')
    if source.startswith('apps/') and not (root/source).is_file():raise RuntimeError(source)
    rows.append({'figmaName':key,'nodeId':node,'componentName':code,'source':source,'note':note})
(root/'docs/design-system/component-source-map.json').write_text(json.dumps({'status':'Source paths verified; native Code Connect unavailable on this Figma plan','mappings':rows},indent=2)+'\n')
print(f'{len(rows)} verified source mappings')
