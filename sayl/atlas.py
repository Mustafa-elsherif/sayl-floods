"""Everything the page needs, in a few small files."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from numpy.typing import NDArray

from .basin import basin
from .fan import MOUTH, SOAK, Fan, wave
from .rain import rarity, read, worst_of_each_year
from .satellite import FAN, band, scenes
from .terrain import DX, Ground, drain

SPEEDS = (1.3, 2.0, 3.0)
"""Metres per second in the channel at the foot of the wadi: slow, likely and fast."""


def pack(ground: NDArray[np.float64]) -> bytes:
    """Heights in centimetres above ten metres below the sea, two bytes each, a row at a time from the north."""
    cm = np.round((ground + 10) * 100)
    return np.clip(cm, 0, 65535).astype("<u2").tobytes()


def picture(scene_day: str) -> NDArray[np.uint8]:
    """The fan in its true colours, stretched so that sand is not white and the sea is not black."""
    scene = scenes(scene_day, scene_day)[scene_day]
    rgb = np.stack([band(scene, n) for n in ("red", "green", "blue")], axis=-1)
    if rgb.min() >= 900:
        rgb -= 1000
    low, high = np.percentile(rgb, [0.5, 99.5], axis=(0, 1))
    return np.asarray(np.clip((rgb - low) / (high - low), 0, 1) ** 0.85 * 255, dtype=np.uint8)


def write(ground: Ground, rain_file: Path, out: Path, *, sky: str | None = None) -> dict[str, object]:
    out.mkdir(parents=True, exist_ok=True)
    fan = Fan.of(ground)
    (out / "ground.bin").write_bytes(pack(fan.ground))
    water = drain(ground.z, ground.z <= 0.3)
    at = ground.cell(*MOUTH)
    basins = {v: basin(water, at, v) for v in SPEEDS}
    middle = basins[2.0]
    days, mm = read(rain_file)
    worst = worst_of_each_year(days, mm)
    rare = rarity(np.array(list(worst.values())))
    rows, cols = fan.ground.shape
    facts: dict[str, object] = {
        "rows": rows,
        "cols": cols,
        "dx": DX,
        "box": FAN,
        "corner": [ground.left + fan.cols.start * DX, ground.top - fan.rows.start * DX],
        "mouth": fan.mouth,
        "soak_mm_h": round(SOAK * 3.6e6, 2),
        "km2": round(middle.km2, 1),
        "longest_km": round(middle.longest_km, 1),
        "shares": {str(v): [round(float(x), 5) for x in b.hydrograph()] for v, b in basins.items()},
        "rain": {
            "years": [[y, round(v, 1)] for y, v in worst.items()],
            "once_in": rare.years,
            "mm": rare.mm,
            "low": rare.low,
            "high": rare.high,
        },
    }
    (out / "facts.json").write_text(json.dumps(facts, separators=(",", ":")))
    if sky:
        from PIL import Image

        Image.fromarray(picture(sky)).save(out / "fan.webp", quality=82, method=6)
    return facts


def reference(ground: Ground, volume: float, until: float) -> dict[str, object]:
    """One flood, as the solver here runs it, for the solver of the page to be held against."""
    fan = Fan.of(ground)
    run = fan.run(*wave(volume), until=until)
    where = np.flatnonzero(run.deepest > 0.05)
    return {
        "volume": volume,
        "until": until,
        "wet_km2": round(len(where) * DX * DX / 1e6, 4),
        "to_sea": round(run.left, 1),
        "soaked": round(run.soaked, 1),
        "cells": where[:: max(1, len(where) // 400)].tolist(),
        "deepest": run.deepest.ravel()[where[:: max(1, len(where) // 400)]].round(4).tolist(),
    }
