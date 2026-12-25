"""Forty-five years of daily rain over the basin, and how rare its worst days are.

From NASA POWER (MERRA-2, corrected with gauges and satellites where there are any). A cell of it is about 50 by
60 kilometres. A desert storm is often smaller, so the record is too gentle on the worst places. It says how one
storm compares with others in the same record, and it is not a rain gauge.
"""

from __future__ import annotations

import json
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from numpy.typing import NDArray
from scipy.stats import genextreme

PLACES = ((29.0, 33.75), (29.0, 34.375), (29.5, 33.75), (29.5, 34.375))
"""Latitude and longitude of the four cells that the basin lies in."""
POWER = (
    "https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR&community=AG"
    "&longitude={lon}&latitude={lat}&start={start}&end={end}&format=JSON&time-standard=UTC"
)


def fetch(start: str = "19810101", end: str = "20251231") -> dict[str, list[float]]:
    """Millimetres for each day, at each of the four places."""
    days: dict[str, list[float]] = {}
    for lat, lon in PLACES:
        url = POWER.format(lat=lat, lon=lon, start=start, end=end)
        with urllib.request.urlopen(url, timeout=180) as got:
            found = json.load(got)["properties"]["parameter"]["PRECTOTCORR"]
        for day, mm in found.items():
            days.setdefault(day, []).append(max(float(mm), 0.0))
    return days


def read(path: Path) -> tuple[list[str], NDArray[np.float64]]:
    """The days, and the mean of the four places on each."""
    days = json.loads(path.read_text())
    return list(days), np.array([np.mean(v) for v in days.values()])


def worst_of_each_year(days: list[str], mm: NDArray[np.float64]) -> dict[int, float]:
    """A hydrological year here starts in September, before the storms of autumn. Years that the record has only
    a part of are left out: their worst day may be missing."""
    worst: dict[int, float] = {}
    seen: dict[int, int] = {}
    for day, v in zip(days, mm, strict=True):
        year = int(day[:4]) + (int(day[4:6]) >= 9)
        worst[year] = max(worst.get(year, 0.0), float(v))
        seen[year] = seen.get(year, 0) + 1
    return {year: v for year, v in worst.items() if seen[year] >= 365}


@dataclass(frozen=True)
class Rarity:
    years: tuple[int, ...]
    mm: tuple[float, ...]
    low: tuple[float, ...]
    high: tuple[float, ...]


def rarity(
    worst: NDArray[np.float64], years: tuple[int, ...] = (2, 5, 10, 25, 50, 100), draws: int = 1000
) -> Rarity:
    """The daily rain that is passed once in so many years, with the range that 90 % of redrawn records give.

    A generalised extreme value law with its shape held at -0.1 (a slightly heavy tail). Forty-five years are too
    few to say what the shape is, and letting it go where it wants makes the hundred-year rain anything at all.
    """
    rng = np.random.default_rng(45)

    def fit(x: NDArray[np.float64]) -> NDArray[np.float64]:
        c, loc, scale = genextreme.fit(x, fc=-0.1)
        return np.asarray(genextreme.ppf(1 - 1 / np.array(years), c, loc, scale))

    redrawn = np.array([fit(rng.choice(worst, len(worst))) for _ in range(draws)])
    low, high = np.percentile(redrawn, [5, 95], axis=0)
    return Rarity(
        years,
        tuple(fit(worst).round(1).tolist()),
        tuple(low.round(1).tolist()),
        tuple(high.round(1).tolist()),
    )
