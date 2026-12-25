"""Pictures from Sentinel-2, read straight from the open archive on AWS: only the part that is needed."""

from __future__ import annotations

import json
import urllib.request
from typing import Any

import numpy as np
from numpy.typing import NDArray

SEARCH = "https://earth-search.aws.element84.com/v1/search"
FAN = (655500.0, 3203000.0, 665500.0, 3215000.0)
"""Left, bottom, right and top of the fan of Nuweiba, in metres of UTM zone 36 north."""
MIDDLE = (34.65, 29.0)


def scenes(start: str, end: str, lon: float = MIDDLE[0], lat: float = MIDDLE[1]) -> dict[str, dict[str, Any]]:
    """The pictures of a place between two days, by day. Where there are two of one day, the clearer."""
    ask = {
        "collections": ["sentinel-2-l2a"],
        "intersects": {"type": "Point", "coordinates": [lon, lat]},
        "datetime": f"{start}T00:00:00Z/{end}T23:59:59Z",
        "limit": 100,
    }
    req = urllib.request.Request(SEARCH, json.dumps(ask).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as got:
        found = json.load(got)["features"]
    clear: dict[str, dict[str, Any]] = {}
    for f in sorted(found, key=lambda f: -f["properties"].get("eo:cloud_cover", 100)):
        clear[f["properties"]["datetime"][:10]] = f
    return dict(sorted(clear.items()))


def band(scene: dict[str, Any], name: str, box: tuple[float, float, float, float] = FAN) -> NDArray[np.float32]:
    """One band over a box, at ten metres, as reflectance times ten thousand."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds

    shape = (round((box[3] - box[1]) / 10), round((box[2] - box[0]) / 10))
    with rasterio.open(scene["assets"][name]["href"]) as f:
        window = from_bounds(*box, f.transform)
        return np.asarray(f.read(1, window=window, out_shape=shape, resampling=Resampling.bilinear), np.float32)
