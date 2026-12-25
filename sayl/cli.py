"""sayl: fetch the ground and the rain, run a flood, hold it against the satellite, write the page's files."""

from __future__ import annotations

import argparse
import json
from datetime import date
from itertools import pairwise
from pathlib import Path

import numpy as np
from numpy.typing import NDArray

from . import atlas, rain, satellite, terrain, trace
from .fan import Fan, wave
from .terrain import DX, Ground


def _ground(data: Path) -> Ground:
    path = data / "ground.npz"
    if not path.exists():
        print("fetching the ground")
        terrain.fetch().save(path)
    return Ground.load(path)


def _change(ground: Ground, fan: Fan, before: str, after: str) -> NDArray[np.float64]:
    """How each cell stands out after a day, as the mean of red and near infrared."""
    days = {d: satellite.scenes(d, d)[d] for d in (before, after)}
    change = np.mean(
        [trace.darker(*(satellite.band(days[d], n) for d in (before, after))) for n in ("red", "nir")], axis=0
    )
    left, _, _, top = satellite.FAN
    return trace.standing_out(trace.on_ground(change, left, top, ground, fan.rows, fan.cols))


def run(a: argparse.Namespace) -> None:
    fan = Fan.of(_ground(a.data))
    got = fan.run(*wave(a.volume * 1e6), until=a.hours * 3600)
    wet = got.deepest > 0.05
    print(f"{a.volume} million m3: {wet.sum() * DX * DX / 1e6:.2f} km2 wet, up to {got.deepest.max():.1f} m deep")
    print(f"{got.left / got.came:.0%} reached the sea, {got.soaked / got.came:.0%} went into the ground")
    print(
        f"the shore is reached after {np.nanmin(got.arrived[fan.open_ground()]) / 60:.0f} minutes at the earliest"
    )


def check(a: argparse.Namespace) -> None:
    ground = _ground(a.data)
    fan = Fan.of(ground)
    where = fan.open_ground()
    water = fan.run(*wave(a.volume * 1e6), until=12 * 3600).deepest
    found = []
    for e in trace.EVENTS:
        stands = _change(ground, fan, e.before, e.after) * (-1 if e.lighter else 1)
        v, o = trace.compare(stands, water, where, fan.mouth), trace.overlap(stands, water, where)
        found.append(
            {
                "before": e.before,
                "after": e.after,
                "lighter": e.lighter,
                "degrees": v.degrees,
                "contrast": [round(c, 4) for c in v.contrast],
                "best": v.best,
                "trace_km2": o.trace_km2,
                "inside": round(o.inside, 3),
                "fan": round(o.fan, 3),
            }
        )
        print(f"{e.after}: best when turned by {v.best}, {o.inside:.0%} of the trace on {o.fan:.0%} of the fan")
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps({"volume": a.volume, "events": found}, separators=(",", ":")))


def scan(a: argparse.Namespace) -> None:
    """Ask the same of every pair of clear pictures in a row, and set the answer beside the rain between them."""
    ground = _ground(a.data)
    fan = Fan.of(ground)
    where = fan.open_ground()
    water = fan.run(*wave(a.volume * 1e6), until=12 * 3600).deepest
    days, mm = rain.read(a.data / "rain.json")
    fell = dict(zip(days, mm, strict=True))
    clear: dict[str, dict[str, object]] = {}
    for year in range(a.start, a.end + 1):
        for half in (("01-01", "06-30"), ("07-01", "12-31")):
            clear |= satellite.scenes(f"{year}-{half[0]}", f"{year}-{half[1]}")
    good = [d for d, s in clear.items() if s["properties"]["eo:cloud_cover"] < a.cloud]  # type: ignore[index]
    rows = []
    for before, after in pairwise(good):
        if (date.fromisoformat(after) - date.fromisoformat(before)).days > 45:
            continue
        try:
            v = trace.compare(_change(ground, fan, before, after), water, where, fan.mouth)
        except OSError as e:
            print(after, "could not be read:", e)
            continue
        between = [float(fell[d]) for d in fell if before.replace("-", "") <= d <= after.replace("-", "")]
        rows.append([before, after, round(v.straight, 4), v.rank, round(max(between, default=0.0), 1)])
        print(*rows[-1], flush=True)
    a.out.write_text(json.dumps(rows, separators=(",", ":")))


def write(a: argparse.Namespace) -> None:
    ground = _ground(a.data)
    if not (a.data / "rain.json").exists():
        print("fetching the rain")
        (a.data / "rain.json").write_text(json.dumps(rain.fetch()))
    atlas.write(ground, a.data / "rain.json", a.out, sky=a.sky)
    (a.out / "reference.json").write_text(
        json.dumps(atlas.reference(ground, 2.5e6, 4 * 3600), separators=(",", ":"))
    )


def pictures(a: argparse.Namespace) -> None:
    atlas.traces(_ground(a.data), a.out, a.volume * 1e6)


def main() -> None:
    p = argparse.ArgumentParser(prog="sayl", description=__doc__)
    p.add_argument("--data", type=Path, default=Path("data"))
    sub = p.add_subparsers(required=True)
    q = sub.add_parser("run", help="send a flood over the fan")
    q.add_argument("--volume", type=float, default=2.5, help="million cubic metres")
    q.add_argument("--hours", type=float, default=12)
    q.set_defaults(go=run)
    q = sub.add_parser("check", help="hold the model against the four floods seen from space")
    q.add_argument("--volume", type=float, default=1.0)
    q.add_argument("--out", type=Path, default=Path("web/public/data/trace.json"))
    q.set_defaults(go=check)
    q = sub.add_parser("scan", help="ask the same of every pair of clear pictures")
    q.add_argument("--volume", type=float, default=1.0)
    q.add_argument("--start", type=int, default=2017)
    q.add_argument("--end", type=int, default=2025)
    q.add_argument("--cloud", type=float, default=14)
    q.add_argument("--out", type=Path, default=Path("web/public/data/scan.json"))
    q.set_defaults(go=scan)
    q = sub.add_parser("atlas", help="write the files of the page")
    q.add_argument("--sky", help="the day of the satellite picture under the water")
    q.add_argument("--out", type=Path, default=Path("web/public/data"))
    q.set_defaults(go=write)
    q = sub.add_parser("pictures", help="draw the traces of the four floods, and the model over them")
    q.add_argument("--volume", type=float, default=1.0)
    q.add_argument("--out", type=Path, default=Path("web/public/data"))
    q.set_defaults(go=pictures)
    a = p.parse_args()
    a.go(a)


if __name__ == "__main__":
    main()
