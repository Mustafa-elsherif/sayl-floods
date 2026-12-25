"""The mountains above one point: how much land drains to it, and how long its water takes to come down."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numba import njit
from numpy.typing import NDArray

from .terrain import DX, Drainage


@njit(cache=True)
def _upstream(to, order, at):  # type: ignore[no-untyped-def]
    """The cells whose water passes `at`. The order goes from the outlets up, so one pass is enough."""
    inside = np.zeros(len(to), np.bool_)
    inside[at] = True
    for i in order:
        if to[i] >= 0 and inside[to[i]]:
            inside[i] = True
    return inside


@njit(cache=True)
def _downhill(to, order, inside, at, cost, cols):  # type: ignore[no-untyped-def]
    """The sum of `cost` along the way from each cell to `at`, in the units of cost times metres."""
    far = np.full(len(to), np.nan)
    far[at] = 0.0
    for i in order:
        if inside[i] and i != at:
            j = to[i]
            step = DX * (1.0 if (i // cols == j // cols or i % cols == j % cols) else 2**0.5)
            far[i] = far[j] + step * cost[i]
    return far


@dataclass(frozen=True)
class Basin:
    inside: NDArray[np.bool_]
    """Which cells drain to the point."""
    path: NDArray[np.float64]
    """How far each is from it along the water's way, in metres."""
    hours: NDArray[np.float64]
    """How long its water takes."""

    @property
    def km2(self) -> float:
        return float(self.inside.sum()) * DX * DX / 1e6

    @property
    def longest_km(self) -> float:
        return float(np.nanmax(self.path)) / 1e3

    def hydrograph(self, bins: int = 48, step: float = 0.5) -> NDArray[np.float64]:
        """What share of water that falls everywhere at once passes in each half hour."""
        many, _ = np.histogram(self.hours[self.inside], bins=bins, range=(0, bins * step))
        return np.asarray(many / many.sum(), dtype=np.float64)


def basin(d: Drainage, at: tuple[int, int], middle: float = 1.6) -> Basin:
    """The basin of a cell.

    Water runs faster where it is steep and where much of it has gathered: its speed is taken to go with
    (slope x area)^0.5, as Maidment and others (1996) proposed, and is kept between 0.1 and 3 m/s. `middle` is
    the speed that the whole basin has on average, in metres per second. Nobody has gauged this wadi's storms
    for us, so it is a choice and not a finding. The atlas shows what happens when it is wrong.
    """
    rows, cols = d.above.shape
    where = at[0] * cols + at[1]
    inside = _upstream(d.to, d.order, where)
    down = np.where(d.to >= 0, d.to, np.arange(d.to.size))
    drop = np.maximum(d.filled.ravel() - d.filled.ravel()[down], 0) / DX
    push = np.sqrt(np.maximum(drop, 1e-3) * d.above.ravel())
    speed = np.clip(middle * push / push[inside].mean(), 0.1, 3.0)
    path = _downhill(d.to, d.order, inside, where, np.ones(d.to.size), cols)
    seconds = _downhill(d.to, d.order, inside, where, 1 / speed, cols)
    return Basin(inside.reshape(rows, cols), path.reshape(rows, cols), (seconds / 3600).reshape(rows, cols))
