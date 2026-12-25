"""The fan of Nuweiba, where the wadi leaves the mountains and the town stands."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray
from scipy.ndimage import distance_transform_edt

from .hydraulics import Flood, flood
from .satellite import FAN
from .terrain import DX, Ground

MOUTH = (660408.0, 3210298.0)
"""Where the wadi comes out between the last two mountains."""
SEA = 0.3
"""Lower than this is the sea."""
GRAVEL = 0.035
"""Manning's roughness of a bed of gravel and sand."""
SOAK = 15 / 3.6e6
"""What wet gravel drinks: fifteen millimetres an hour, in metres per second."""


@dataclass(frozen=True)
class Fan:
    ground: NDArray[np.float64]
    sea: NDArray[np.bool_]
    rows: slice
    cols: slice
    mouth: tuple[int, int]

    @classmethod
    def of(cls, g: Ground) -> Fan:
        top, left = g.cell(FAN[0], FAN[3])
        bottom, right = g.cell(FAN[2], FAN[1])
        z = g.z[top:bottom, left:right].astype(np.float64)
        r, c = g.cell(*MOUTH)
        return cls(z, z <= SEA, slice(top, bottom), slice(left, right), (r - top, c - left))

    @property
    def inlet(self) -> NDArray[np.int64]:
        """The mouth is about ninety metres wide."""
        r, c = self.mouth
        return np.array([[r - 1, c], [r, c], [r + 1, c]], dtype=np.int64)

    def open_ground(self) -> NDArray[np.bool_]:
        """Where a trace can be looked for: on the fan, away from the mountains, the mouth and the wet shore."""
        rows, cols = self.ground.shape
        r, c = np.mgrid[:rows, :cols]
        far = np.hypot(r - self.mouth[0], c - self.mouth[1])
        steep = np.hypot(*np.gradient(self.ground, DX))
        shore = distance_transform_edt(~self.sea) * DX
        return np.asarray(
            ~self.sea
            & (c > self.mouth[1] + 2)
            & (shore > 240)
            & (steep < 0.09)
            & (self.ground < 60)
            & (far > 8)
            & (far < 140)
        )

    def run(
        self,
        times: NDArray[np.float64],
        flows: NDArray[np.float64],
        *,
        until: float,
        manning: float = GRAVEL,
        soak: float = SOAK,
    ) -> Flood:
        """Send a river of `flows` cubic metres per second at `times` seconds through the mouth."""
        return flood(
            self.ground,
            DX,
            until,
            gone=self.sea,
            inlet=self.inlet,
            times=times,
            flows=flows,
            manning=manning,
            soak=soak,
        )


def wave(volume: float, peak_h: float = 2.0, end_h: float = 9.0) -> tuple[NDArray[np.float64], NDArray[np.float64]]:
    """A river that rises for two hours and falls for seven, the shape that floods of dry wadis have."""
    return np.array([0, peak_h, end_h]) * 3600.0, np.array([0, 2 * volume / (end_h * 3600), 0])
