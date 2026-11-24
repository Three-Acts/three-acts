"""Launch configured native MCP client without printing/copying credentials."""
from pathlib import Path
import json
import os
import subprocess
import tomllib

repo = Path(__file__).resolve().parents[3]
with (Path.home() / '.codex/config.toml').open('rb') as stream:
    config = tomllib.load(stream)
packages = list((Path.home() / '.npm/_npx').glob('*/node_modules/figma-console-mcp/package.json'))
if not packages:
    raise SystemExit('Configured figma-console-mcp package is not installed')
package = max(packages, key=lambda item: tuple(int(n) for n in json.loads(item.read_text())['version'].split('.')[:3]))
environment = os.environ.copy()
environment.update(config['mcp_servers']['figma-console'].get('env', {}))
subprocess.run(['node', str(repo / 'scripts/figma/triads/desktop-broker.mjs'), str(package.parent)], env=environment, check=True)
