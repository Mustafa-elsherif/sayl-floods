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

    def hydrograph(self, bins: int = 72, step: float = 0.5) -> NDArray[np.float64]:
        """What share of water that falls everywhere at once passes in each half hour."""
        many, _ = np.histogram(self.hours[self.inside], bins=bins, range=(0, bins * step))
        return np.asarray(many / many.sum(), dtype=np.float64)


HILL = 0.15
"""Metres per second on a hillside, before the water finds a channel."""
CHANNEL = 0.05e6
"""Square metres of land above a cell that make it a channel."""


def basin(d: Drainage, at: tuple[int, int], fast: float = 2.0) -> Basin:
    """The basin of a cell.

    On the hillsides water creeps. In the channels it runs at `fast` metres per second at the foot of the basin,
    and slower above, with the tenth power of the land that drains there: a river that is a thousand times smaller
    is half as fast (Leopold and Maddock, 1953). Nobody has published a gauge record of this wadi that we could
    fit, so `fast` is a choice and not a finding. The atlas shows what happens when it is wrong.
    """
    rows, cols = d.above.shape
    where = at[0] * cols + at[1]
    inside = _upstream(d.to, d.order, where)
    land = d.above.ravel() * DX * DX
    speed = np.where(land < CHANNEL, HILL, fast * np.minimum(land / land[where], 1) ** 0.1)
    path = _downhill(d.to, d.order, inside, where, np.ones(d.to.size), cols)
    seconds = _downhill(d.to, d.order, inside, where, 1 / speed, cols)
    return Basin(inside.reshape(rows, cols), path.reshape(rows, cols), (seconds / 3600).reshape(rows, cols))
