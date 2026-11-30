"""Apply a prepared dashboard through the supported HA WebSocket API.

Run in an authenticated HA app terminal. Credentials are read from the app's
environment; they are never saved, printed, or included in frontend assets.
Usage: python3 ha-config.py dashboard.json /local/wall-panel/card.js?v=VERSION
Requires websocket-client (install into a temporary directory if necessary).
"""
import json
import os
import sys
import time
from pathlib import Path
import websocket

dashboard_path, resource_url = sys.argv[1:3]
config = None if dashboard_path == '@current' else json.loads(Path(dashboard_path).read_text())
token = os.environ['SUPERVISOR_TOKEN']
ws = websocket.create_connection('ws://supervisor/core/websocket', timeout=30)
assert json.loads(ws.recv())['type'] == 'auth_required'
ws.send(json.dumps({'type': 'auth', 'access_token': token}))
if json.loads(ws.recv())['type'] != 'auth_ok':
    raise RuntimeError('HA rejected the existing app credentials')
sequence = 0

def request(kind, **data):
    global sequence
    sequence += 1
    ws.send(json.dumps({'id': sequence, 'type': kind, **data}))
    while True:
        result = json.loads(ws.recv())
        if result.get('id') == sequence:
            if not result.get('success'):
                raise RuntimeError(str(result.get('error')))
            return result.get('result')

# Only the explicitly named wall-panel dashboard and matching resource change.
# Back up the existing dashboard before replacing it.
if config is not None:
    previous = request('lovelace/config', url_path='wall-panel')
    backup = Path(dashboard_path).with_name('wall-panel-backup-' + str(int(time.time())) + '.json')
    backup.write_text(json.dumps(previous, indent=2))
    request('lovelace/config/save', url_path='wall-panel', config=config)
resources = request('lovelace/resources')
resource = next((r for r in resources if r['url'].split('?')[0] == resource_url.split('?')[0]), None)
if resource:
    request('lovelace/resources/update', resource_id=resource['id'], url=resource_url, res_type='module')
else:
    request('lovelace/resources/create', url=resource_url, res_type='module')
request('fire_event', event_type='lovelace_updated', event_data={'url_path': 'wall-panel/resources'})
ws.close()
print('Wall Panel dashboard and resource updated. Previous configuration backed up locally.')
