"""The ground: its height, and where water on it runs to.

Heights are from Copernicus DEM GLO-30, open data by ESA on AWS. They were measured by radar between 2011 and
2015, one for every thirty metres, and they include the tops of buildings and trees.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from numba import njit
from numpy.typing import NDArray

DX = 30.0
UTM = "EPSG:32636"
SINAI = (33.75, 28.75, 34.75, 29.95)
"""West, south, east and north of the piece that holds the whole of Wadi Watir."""
TILE = "https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif"


@dataclass(frozen=True)
class Ground:
    """Heights in metres, and the place of the outer corner of the first cell, in UTM zone 36 north."""

    z: NDArray[np.float32]
    left: float
    top: float

    def cell(self, x: float, y: float) -> tuple[int, int]:
        return int((self.top - y) // DX), int((x - self.left) // DX)

    def place(self, r: float, c: float) -> tuple[float, float]:
        """The middle of a cell."""
        return self.left + (c + 0.5) * DX, self.top - (r + 0.5) * DX

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(path, z=self.z, corner=np.array([self.left, self.top]))

    @classmethod
    def load(cls, path: Path) -> Ground:
        with np.load(path) as f:
            return cls(f["z"], float(f["corner"][0]), float(f["corner"][1]))


def tiles(west: float, south: float, east: float, north: float) -> list[str]:
    """The names of the one-degree tiles that cover a box in the north-east of the world."""
    return [
        f"Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM"
        for lat in range(int(np.floor(south)), int(np.ceil(north)))
        for lon in range(int(np.floor(west)), int(np.ceil(east)))
    ]


def fetch(box: tuple[float, float, float, float] = SINAI) -> Ground:
    """Read the heights over the network, and lay them on a grid of thirty metres."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.merge import merge
    from rasterio.warp import calculate_default_transform, reproject

    open_ones = [rasterio.open("/vsicurl/" + TILE.format(t)) for t in tiles(*box)]
    try:
        found, at = merge(open_ones, bounds=box)
        crs = open_ones[0].crs
    finally:
        for f in open_ones:
            f.close()
    to, wide, high = calculate_default_transform(
        crs, UTM, found.shape[2], found.shape[1], *box, resolution=DX
    )
    z = np.full((high, wide), -999, dtype=np.float32)
    reproject(
        found[0],
        z,
        src_transform=at,
        src_crs=crs,
        dst_transform=to,
        dst_crs=UTM,
        resampling=Resampling.bilinear,
        dst_nodata=-999,
    )
    return Ground(z, float(to.c), float(to.f))


@njit(cache=True)
def _sift_up(keys, cells, k):  # type: ignore[no-untyped-def]
    key, cell = keys[k], cells[k]
    while k > 0 and keys[(k - 1) // 2] > key:
        keys[k], cells[k] = keys[(k - 1) // 2], cells[(k - 1) // 2]
        k = (k - 1) // 2
    keys[k], cells[k] = key, cell


@njit(cache=True)
def _sift_down(keys, cells, many):  # type: ignore[no-untyped-def]
    key, cell, k = keys[many], cells[many], 0
    while 2 * k + 1 < many:
        child = 2 * k + 1
        if child + 1 < many and keys[child + 1] < keys[child]:
            child += 1
        if keys[child] >= key:
            break
        keys[k], cells[k] = keys[child], cells[child]
        k = child
    keys[k], cells[k] = key, cell


@njit(cache=True)
def _drain(z, out):  # type: ignore[no-untyped-def]
    rows, cols = z.shape
    many = rows * cols
    height = z.copy().ravel()
    to, order = np.full(many, -1, np.int32), np.empty(many, np.int32)
    seen = np.zeros(many, np.bool_)
    keys, cells = np.empty(many + 1, np.float32), np.empty(many + 1, np.int32)
    waiting = done = 0
    for i in range(many):
        r, c = divmod(i, cols)
        if out[r, c] or r == 0 or c == 0 or r == rows - 1 or c == cols - 1:
            seen[i] = True
            keys[waiting], cells[waiting] = height[i], i
            _sift_up(keys, cells, waiting)
            waiting += 1
    while waiting > 0:
        i, low = cells[0], keys[0]
        waiting -= 1
        _sift_down(keys, cells, waiting)
        order[done] = i
        done += 1
        r, c = divmod(i, cols)
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                rr, cc = r + dr, c + dc
                j = rr * cols + cc
                if (dr == 0 and dc == 0) or not (0 <= rr < rows and 0 <= cc < cols) or seen[j]:
                    continue
                seen[j] = True
                to[j] = i
                height[j] = max(height[j], low + 1e-3)
                keys[waiting], cells[waiting] = height[j], j
                _sift_up(keys, cells, waiting)
                waiting += 1
    above = np.ones(many, np.float32)
    for k in range(many - 1, -1, -1):
        if to[order[k]] >= 0:
            above[to[order[k]]] += above[order[k]]
    return to, order, above.reshape(rows, cols), height.reshape(rows, cols)


@dataclass(frozen=True)
class Drainage:
    """Where each cell's water goes next (-1 where it leaves), the cells from the outlets up, how many cells
    drain through each, and the heights with their hollows filled."""

    to: NDArray[np.int32]
    order: NDArray[np.int32]
    above: NDArray[np.float32]
    filled: NDArray[np.float32]


def drain(z: NDArray[np.float32], out: NDArray[np.bool_]) -> Drainage:
    """Priority-flood (Barnes, Lehman and Mulla, 2014): from the sea upwards, always to the lowest neighbour
    that has not been reached. Every cell then has a way down to the sea, through any hollow on the way."""
    return Drainage(*_drain(np.asarray(z, dtype=np.float32), out))
