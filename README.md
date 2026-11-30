# Wall Panel

A Home Assistant dashboard card for room controls, live cameras, audio and doorbell takeover. Each browser keeps its own start room, shortcuts and screen preferences. Device state always comes from Home Assistant.

## Install

Build with `npm ci && npm run check`. Copy `dist/ha-wall-panel-live.js` to `/config/www/wall-panel/ha-wall-panel-live.js`. Add `/local/wall-panel/ha-wall-panel-live.js` as a JavaScript module dashboard resource. Create a Panel view containing:

```yaml
type: custom:ha-wall-panel-live
```

Rooms are discovered from Home Assistant's area, device and entity registries. Assign devices and sensors to areas in HA. Temperature, humidity and illuminance appear only when a real reading is available. Climate current temperature is used when no temperature sensor is assigned.

## Private configuration

Keep house configuration in your HA dashboard, outside this repository. Optional card settings:

```yaml
type: custom:ha-wall-panel-live
profile: main
start_room: Example room
doorbell_entity: event.example_doorbell
doorbell_camera: camera.example_doorbell
doorbell_seconds: 20
# Optional: offer a confirmed unlock action inside the doorbell overlay.
doorbell_lock: lock.example_front_door
christmas_time_entity: input_boolean.example_christmas_time
christmas_trees:
  "1":
    name: First tree
    entity: switch.example_first_tree
  "2":
    name: Second tree
    entity: switch.example_second_tree
christmas_outdoor_lights:
  house:
    entity: light.example_house_lights
  garage:
    entity: light.example_garage_lights
rooms:
  - name: Example room
    groups:
      - label: Lamps
        type: light
        entities:
          - light.example_left
          - light.example_right
    off_entities:
      - light.example_left
      - light.example_right
      - climate.example_room
```

`rooms[].entities` can override discovered controls, `rooms[].sensors` can override readings, and `hidden_entities` removes individual entities. `entity_rooms` maps an entity ID to an area ID or room name. Group members should have matching capabilities. `off_entities` is explicit so one room's Off never unexpectedly stops other rooms. A shared audio group's behaviour also depends on the player integration's implementation of turn_off/unjoin.

Tap toggles individual lights, covers and locks. Light cards show their state through their icon; accessible names remain available to screen readers. A room lighting overview opens its individual lights. Hold a dimmable or colour light to open its controls; on/off-only lights have no settings. Climate cards open their controls on tap, with power inside the overlay. The bottom bar shows only the current room; Sessions opens powered audio/video zones with individual Room Off controls. Hold a room to add a top shortcut, and hold a shortcut to remove it. These preferences are local to the browser and profile. Clearing browser data resets them; separate iPads/screens remain independent.

The optional `guest_wifi` setting accepts `ssid`, `security` (default `nopass`), `password` for secured Wi-Fi and `portal_password` for a separate captive portal. Credentials remain in private HA configuration and are visible to users who can access that dashboard.

`christmas_trees` assigns a named switch to each Christmas tree across all screens. `christmas_outdoor_lights` adds optional house and garage controls. Each outdoor entry takes a light or switch `entity` and an optional `name`. All Off targets the active devices on the Christmas screen. Set `christmas_time_entity` to a Home Assistant Toggle helper to make Christmas visibility a shared setting. Without a helper, each screen controls Christmas visibility locally.

## Doorbell service test

There is deliberately no test button on the wall screen. Install the script from `examples/wall_panel_doorbell.yaml` as a HA package, or copy the script definition into the HA script editor. Call `script.wall_panel_test_doorbell` from Developer Tools > Actions.

The script fires the HA event `wall_panel_doorbell`. All connected panels show their configured camera over the current screen for 20 seconds by default (configurable 5–120). A second event extends the timeout. Close dismisses the overlay immediately, preserving the selected room. When `doorbell_lock` is configured, an unlock request requires confirmation and any code required by Home Assistant. Real doorbell entity changes use the same overlay. A physical-doorbell automation can also fire the event.

The panel must be open and connected. Waking a sleeping/locked tablet requires device-specific kiosk setup and cannot be provided by a browser card alone.

## Audio and cameras

Sonos, Music Assistant and Control4 remain separate HA integrations behind one interface. Native HA media browsing provides favourites; Music Assistant players additionally support catalogue search through its configured providers. Room grouping uses standard `media_player.join` / `unjoin`, only for players reporting grouping support and within the same integration platform. An integration may reject a route it cannot physically support. Control4 routes need the bridge's audio session support. Apple Music and other providers must be connected in Music Assistant separately; a Sonos login is not reused.

Camera playback uses HA's native picture-entity card and the existing signed-in HA session. No HA token, camera URL, IP address, music login or house configuration is included in the bundle.

## Development

`npm run check` runs syntax checks, model/controller tests and the production build. No device is operated by these tests.
