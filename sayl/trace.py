"""Did the water go where the model says?

Four floods of Wadi Watir ran over the fan between clear pictures of Sentinel-2. After three of them the ground was
darker where the water had run, because the next picture came within days and the silt was damp. After the greatest,
in October 2026, the next clear picture came two weeks later. The silt had dried, and it was lighter.

A stripe could be anything, so the comparison is made against the model itself, turned about the head of the fan.
If the model knows where the water goes, the ground under its flood has changed more than the ground under the same
flood turned by a few degrees. If it only knows that floods are long, thin and point to the sea, turning it changes
nothing.

That alone is not enough. The bed of the wadi is there all year, and it can look a little darker or lighter than its
surroundings between any two days. So the same is asked of every pair of clear pictures of nine years.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray
from scipy.ndimage import affine_transform, binary_dilation, map_coordinates, median_filter, uniform_filter

from .terrain import DX, Ground


@dataclass(frozen=True)
class Event:
    before: str
    after: str
    lighter: bool = False
    """Whether the silt had dried by the day of the second picture."""


EVENTS = (
    Event("2026-10-23", "2026-11-12", lighter=True),
    Event("2023-03-11", "2023-03-16"),
    Event("2021-11-06", "2021-11-16"),
    Event("2020-03-06", "2020-03-16"),
)
"""The clear picture before each flood that was seen, and the first clear one after it."""


def darker(before: NDArray[np.float32], after: NDArray[np.float32]) -> NDArray[np.float64]:
    """The change of a band between two days, as a logarithm. Below zero is darker."""
    return np.asarray(np.log((after + 100.0) / (before + 100.0)), dtype=np.float64)


def on_ground(
    picture: NDArray[np.float64], left: float, top: float, ground: Ground, rows: slice, cols: slice
) -> NDArray[np.float64]:
    """A picture of ten metres seen at the middle of each cell of the ground."""
    r, c = np.mgrid[rows, cols]
    x, y = ground.left + (c + 0.5) * DX, ground.top - (r + 0.5) * DX
    at = np.array([(top - y) / 10 - 0.5, (x - left) / 10 - 0.5])
    return np.asarray(map_coordinates(uniform_filter(picture, 3), at, order=1, mode="nearest"))


def standing_out(change: NDArray[np.float64], size: int = 21) -> NDArray[np.float64]:
    """The change of each cell beside that of the 600 metres around it. The whole valley was damp."""
    return np.asarray(change - median_filter(change, size=size))


def turned(water: NDArray[np.float64], about: tuple[int, int], degrees: float) -> NDArray[np.float64]:
    a = np.deg2rad(degrees)
    m = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    at = np.array(about, dtype=float)
    return np.asarray(affine_transform(water.astype(float), m, offset=at - m @ at, order=1))


@dataclass(frozen=True)
class Verdict:
    degrees: tuple[int, ...]
    contrast: tuple[float, ...]
    """How the ground under the flood stands out, for each turn. Below zero is darker than around it."""

    @property
    def straight(self) -> float:
        return self.contrast[self.degrees.index(0)]

    @property
    def rank(self) -> int:
        """How many of the turned floods lie on darker ground than the true one. Zero is the best there is."""
        return sum(c < self.straight for c in self.contrast)

    @property
    def best(self) -> int:
        return self.degrees[int(np.argmin(self.contrast))]


def compare(
    contrast: NDArray[np.float64],
    deepest: NDArray[np.float64],
    where: NDArray[np.bool_],
    about: tuple[int, int],
    widest: int = 40,
    step: int = 2,
    deep: float = 0.15,
) -> Verdict:
    degrees = tuple(range(-widest, widest + 1, step))
    found = []
    for d in degrees:
        under = (turned(deepest, about, d) > deep) & where
        found.append(float(contrast[under].mean()) if under.sum() > 50 else 0.0)
    return Verdict(degrees, tuple(found))


@dataclass(frozen=True)
class Overlap:
    trace_km2: float
    """The part of the fan that became clearly darker."""
    inside: float
    """The share of it that lies under the flood, or beside it."""
    fan: float
    """The share of the whole fan that is under the flood, or beside it. If the model knew nothing, the two
    shares would be the same."""

    @property
    def times(self) -> float:
        return self.inside / self.fan if self.fan else 0.0


def overlap(
    contrast: NDArray[np.float64], deepest: NDArray[np.float64], where: NDArray[np.bool_], clearly: float = 4.0
) -> Overlap:
    """How much of what became clearly darker (by four robust standard deviations) lies under the flood."""
    seen = contrast[where]
    middle = np.median(seen)
    spread = 1.4826 * np.median(np.abs(seen - middle))
    trace = (contrast < middle - clearly * spread) & where
    under = np.asarray(binary_dilation(deepest > 0.05)) & where
    return Overlap(
        round(float(trace.sum()) * DX * DX / 1e6, 3),
        float((trace & under).sum() / max(trace.sum(), 1)),
        float(under.sum() / where.sum()),
    )
