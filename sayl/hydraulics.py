"""Water over land, in two dimensions.

The local inertial form of the shallow water equations (Bates, Horritt and Fewtrell, 2010; de Almeida and
Bates, 2013) on a square grid. Gravity, friction and the water's own inertia are kept. What is dropped is the
term that carries momentum sideways, which matters in hydraulic jumps and behind buildings, and matters little
for the spreading of a flood over a fan of gravel. It is the form that LISFLOOD-FP and many flood maps use.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numba import njit, prange
from numpy.typing import NDArray

Grid = NDArray[np.float64]
G = 9.81
DRY = 1e-4
"""Water shallower than a tenth of a millimetre stays where it is."""
FASTEST = 3.0
"""How many times faster than a wave of its own depth water may run. Solvers of this form often stop at one,
which is right for lowland rivers. On the fan at Nuweiba the ground falls two metres in a hundred, water runs
faster than its waves, and a limit of one made a steady river 11 to 60 % too deep."""
WET = 0.05
"""Water deeper than five centimetres counts as having arrived."""


@njit(cache=True, parallel=True)
def _step(  # type: ignore[no-untyped-def]
    z, h, qx, qy, gate, manning, dx, dt
):
    """Move the water once. `qx[r, c]` goes from cell c-1 to cell c, and `qy[r, c]` from row r-1 to row r."""
    rows, cols = z.shape
    for r in prange(rows):
        for c in range(1, cols):
            qx[r, c] = _through(z[r, c - 1], z[r, c], h[r, c - 1], h[r, c], qx[r, c], manning, dx, dt)
    for r in prange(1, rows):
        for c in range(cols):
            qy[r, c] = _through(z[r - 1, c], z[r, c], h[r - 1, c], h[r, c], qy[r, c], manning, dx, dt)
    # No cell gives more water than it holds.
    for r in prange(rows):
        for c in range(cols):
            out = max(qx[r, c + 1], 0.0) + max(-qx[r, c], 0.0) + max(qy[r + 1, c], 0.0) + max(-qy[r, c], 0.0)
            gate[r, c] = min(1.0, h[r, c] * dx / (out * dt)) if out > 0 else 1.0
    for r in prange(rows):
        for c in range(1, cols):
            qx[r, c] *= gate[r, c - 1] if qx[r, c] > 0 else gate[r, c]
    for r in prange(1, rows):
        for c in range(cols):
            qy[r, c] *= gate[r - 1, c] if qy[r, c] > 0 else gate[r, c]
    for r in prange(rows):
        for c in range(cols):
            h[r, c] += dt / dx * (qx[r, c] - qx[r, c + 1] + qy[r, c] - qy[r + 1, c])


@njit(cache=True)
def _through(za, zb, ha, hb, q, manning, dx, dt):  # type: ignore[no-untyped-def]
    """The flow per metre of width between two neighbours, from a to b."""
    if ha <= DRY and hb <= DRY:
        return 0.0
    a, b = za + ha, zb + hb
    deep = max(a, b) - max(za, zb)
    if deep <= DRY:
        return 0.0
    q = (q - G * deep * dt * (b - a) / dx) / (1 + G * dt * manning * manning * abs(q) / deep ** (7 / 3))
    most = FASTEST * deep * np.sqrt(G * deep)
    return min(max(q, -most), most)


@njit(cache=True)
def _run(  # type: ignore[no-untyped-def]
    z, h, gone, inlet, times, flows, until, manning, soak, dx, slow
):
    rows, cols = z.shape
    qx, qy, gate = np.zeros((rows, cols + 1)), np.zeros((rows + 1, cols)), np.ones((rows, cols))
    deepest, fastest, arrived = h.copy(), np.zeros((rows, cols)), np.full((rows, cols), np.nan)
    came, left, soaked, t = 0.0, 0.0, 0.0, 0.0
    cell = dx * dx
    while t < until:
        top = 0.0
        for r in range(rows):
            for c in range(cols):
                top = max(top, h[r, c])
        dt = min(5.0, slow * dx / np.sqrt(G * max(top, 0.05)), until - t)
        _step(z, h, qx, qy, gate, manning, dx, dt)
        if len(inlet) > 0:
            q = np.interp(t + dt / 2, times, flows)
            came += q * dt
            for k in range(len(inlet)):
                h[inlet[k, 0], inlet[k, 1]] += q * dt / len(inlet) / cell
        t += dt
        for r in range(rows):
            for c in range(cols):
                deep = h[r, c]
                if deep <= 0:
                    continue
                if gone[r, c]:
                    left += deep * cell
                    h[r, c] = 0.0
                    continue
                drunk = min(deep, soak * dt)
                soaked += drunk * cell
                deep -= drunk
                h[r, c] = deep
                deepest[r, c] = max(deepest[r, c], deep)
                if deep > WET:
                    if np.isnan(arrived[r, c]):
                        arrived[r, c] = t
                    speed = max(abs(qx[r, c]), abs(qx[r, c + 1]), abs(qy[r, c]), abs(qy[r + 1, c])) / deep
                    fastest[r, c] = max(fastest[r, c], speed)
    return h, deepest, fastest, arrived, came, left, soaked


@dataclass(frozen=True)
class Flood:
    """What a flood did. Depths in metres, speeds in metres per second, arrival in seconds from its start."""

    depth: Grid
    deepest: Grid
    fastest: Grid
    arrived: Grid
    came: float
    left: float
    soaked: float

    def lost(self, dx: float) -> float:
        """Water that cannot be accounted for, in cubic metres. It is rounding, or a mistake."""
        return self.came - self.left - self.soaked - float(self.depth.sum()) * dx * dx


def flood(
    ground: Grid,
    dx: float,
    until: float,
    *,
    water: Grid | None = None,
    gone: NDArray[np.bool_] | None = None,
    inlet: NDArray[np.int64] | None = None,
    times: Grid | None = None,
    flows: Grid | None = None,
    manning: float = 0.035,
    soak: float = 0.0,
    slow: float = 0.4,
) -> Flood:
    """Run water over `ground` for `until` seconds.

    `gone` marks where water leaves for good, such as the sea. `inlet` lists the cells where the river comes
    in, and `times` and `flows` say how much. `soak` is what the ground drinks, in metres per second. `slow`
    is the share of the longest stable step that is taken.
    """
    z = np.ascontiguousarray(ground, dtype=np.float64)
    h = np.zeros_like(z) if water is None else np.array(water, dtype=np.float64)
    if h.shape != z.shape:
        raise ValueError(f"the water is {h.shape} and the ground is {z.shape}")
    out = _run(
        z,
        h,
        np.zeros(z.shape, dtype=np.bool_) if gone is None else gone,
        np.zeros((0, 2), dtype=np.int64) if inlet is None else np.asarray(inlet, dtype=np.int64),
        np.zeros(1) if times is None else np.asarray(times, dtype=np.float64),
        np.zeros(1) if flows is None else np.asarray(flows, dtype=np.float64),
        float(until),
        float(manning),
        float(soak),
        float(dx),
        float(slow),
    )
    return Flood(*out)
