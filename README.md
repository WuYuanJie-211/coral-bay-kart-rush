# Coral Bay Kart Rush

![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/WuYuanJie-211/coral-bay-kart-rush/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/WuYuanJie-211/coral-bay-kart-rush/reward.svg)

Entry for the [make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Coral Bay Kart Rush is a bright, toy-plastic chase-camera kart racer that runs as a single HTML game under `game/`. Eight karts race three laps around a sunny coral-bay circuit: hold a drift through corners to charge a mini-turbo, grab item boxes for NITRO, MISSILE and OIL, and fight your way from the back of the grid to the podium.

## Controls

| Action | Keys |
| --- | --- |
| Steer / throttle / brake | Arrow keys or WASD |
| Drift (charge mini-turbo) | Space or Shift |
| Use item | E or Ctrl |
| Start / restart | Enter |
| Pause | P |
| Respawn on track | R |

## Staged screenshots

| Shot | Lap | Position | Time | Speed | Item / state |
| --- | --- | --- | --- | --- | --- |
| `screenshots/1-grid-start.jpg` | LAP 1/3 | POS 5/8 | 00:07.35 | 128 km/h | — |
| `screenshots/2-drift-boost.jpg` | LAP 2/3 | POS 3/8 | 00:54.20 | 172 km/h | BOOST 78%, NITRO x1 |
| `screenshots/3-item-missile.jpg` | LAP 3/3 | POS 2/8 | 01:30.30 | 150 km/h | MISSILE x1, LOCK |

## Play locally

Open `game/index.html` in a browser, or serve the repo root with any static file server and visit `/game/`.

## Validation

Run the built-in checks with:

```sh
node scripts/validate.mjs
```

## How a race plays out

You start mid-grid, so the opening lap is about clean lines and early drifts rather than hero moves. By lap two the pack strings out: chained mini-turbos and a well-timed NITRO are how you close on the leaders, while OIL slicks punish anyone glued to your bumper. On the final lap a MISSILE lock-on can flip second place in one corner — or leave you exposed if you fire too early. The HUD keeps lap, position, race time, speed, boost charge and held item readable at a glance, and the minimap tracks all eight karts so you always know where the threat is coming from.

## License

MIT — see [LICENSE](LICENSE).
