"""How much of the rain runs off, and when it comes down."""

from __future__ import annotations

import numpy as np
from numpy.typing import ArrayLike, NDArray

ROCK = (78.0, 85.0, 92.0)
"""Curve numbers for Wadi Watir. Published studies of this basin use from 78 to 92; the middle is ours."""


def runoff(rain_mm: ArrayLike, curve: float) -> NDArray[np.float64]:
    """The rain that is not drunk by the ground, in millimetres, by the curve number of the Soil Conservation
    Service. The ground takes the first fifth of what it can hold before anything runs at all."""
    if not 0 < curve <= 100:
        raise ValueError("a curve number is above 0 and at most 100")
    p = np.asarray(rain_mm, dtype=np.float64)
    holds = 25400 / curve - 254
    left = np.maximum(p - 0.2 * holds, 0)
    return np.asarray(np.divide(left**2, left + holds, out=np.zeros_like(left), where=left > 0))


def volume(rain_mm: float, curve: float, km2: float) -> float:
    """Cubic metres of water from rain of the same depth over a whole basin."""
    return float(runoff(rain_mm, curve)) * km2 * 1e3


def arrive(
    rain_mm: ArrayLike, curve: float, km2: float, shares: ArrayLike, step_h: float = 0.5
) -> NDArray[np.float64]:
    """The river at the foot of the basin, in cubic metres per second for each step, from rain given step by step.

    The curve number is applied to the rain that has fallen so far, so the same shower gives more water when it
    falls on wet rock.
    """
    fallen = np.cumsum(np.asarray(rain_mm, dtype=np.float64))
    ran = np.diff(runoff(fallen, curve), prepend=0.0)
    return np.convolve(ran, np.asarray(shares, dtype=np.float64)) * km2 * 1e3 / (step_h * 3600)
