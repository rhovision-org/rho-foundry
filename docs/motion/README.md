# Enumerate the states, then compile the arithmetic

The first plate plots the exact 261 reachable pairs of held and issued counts in the 32-seat fixture with a hold limit of eight. The free count follows from the fixed total. The second plate shows the million-seat quota contract. The manager calls `fill_quota`, changing the counters to 750,000 free, 250,000 held and zero issued at revision 1.

The line over the bar marks the planned quantity. The counters change together when the operation commits. [Static storyboard](overview.png) · [Symbolic backend and benchmark](../SYMBOLIC.md)

Regenerate with Python, Pillow, fontconfig, Latin Modern Roman and Noto Sans.

```sh
python3 docs/motion/render.py
```

The command writes the GIF and the static PNG beside the renderer.

### Quota replay

`quota-replay.gif` and its static `quota-replay.png` storyboard illustrate the initial million-seat quota, the clerk denial, the manager's accepted fill and a stale competing request. Values follow the controlled fixture sequence and same-revision race in `tools/probe_symbolic.py`; animation duration does not measure native runtime latency. Reproduce with Pillow and DejaVu Sans available:

```sh
python3 tools/render_quota_motion.py
```
