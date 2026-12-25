import json

import numpy as np
import pytest

from sayl import atlas
from sayl.fan import MOUTH
from sayl.satellite import FAN
from sayl.terrain import DX, Ground


@pytest.fixture(scope="module")
def ground() -> Ground:
    """Two mountains, a valley between them, and the cone of its gravel going into the sea."""
    left, top = FAN[0] - 3000, FAN[3] + 300
    rows, cols = 430, 470
    r, c = np.mgrid[:rows, :cols]
    x, y = left + (c + 0.5) * DX, top - (r + 0.5) * DX
    far = np.hypot(x - MOUTH[0], y - MOUTH[1])
    cone = 40 - far * 0.012
    valley = 40 + (MOUTH[0] - x) * 0.01 + np.abs(y - MOUTH[1]) * 0.3
    return Ground(np.where(x < MOUTH[0], valley, cone).astype(np.float32), left, top)


def test_heights_keep_their_centimetres() -> None:
    z = np.array([[-3.21, 0.0], [12.345, 640.0]])
    back = np.frombuffer(atlas.pack(z), "<u2").reshape(2, 2) / 100 - 10
    assert back == pytest.approx(z, abs=0.0051)


def test_the_files_of_the_page(ground: Ground, tmp_path) -> None:  # type: ignore[no-untyped-def]
    from datetime import date, timedelta

    rng = np.random.default_rng(10)
    days = [date(1990, 9, 1) + timedelta(days=k) for k in range(365 * 20)]
    rain = tmp_path / "rain.json"
    rain.write_text(
        json.dumps({f"{d:%Y%m%d}": [float(v)] for d, v in zip(days, rng.gamma(0.05, 8, len(days)), strict=True)})
    )
    atlas.write(ground, rain, tmp_path / "out")
    facts = json.loads((tmp_path / "out" / "facts.json").read_text())
    assert (tmp_path / "out" / "ground.bin").stat().st_size == 2 * facts["rows"] * facts["cols"]
    assert set(facts["shares"]) == {"1.3", "2.0", "3.0"}
    for shares in facts["shares"].values():
        assert sum(shares) == pytest.approx(1, abs=0.001)
    assert facts["km2"] > 1
    r, c = facts["mouth"]
    assert facts["corner"][0] + (c + 0.5) * DX == pytest.approx(MOUTH[0], abs=DX)
    assert facts["corner"][1] - (r + 0.5) * DX == pytest.approx(MOUTH[1], abs=DX)


def test_a_reference_flood_says_what_it_did(ground: Ground) -> None:
    ref = atlas.reference(ground, 1e6, 3 * 3600)
    assert ref["wet_km2"] > 0.2  # type: ignore[operator]
    assert len(ref["cells"]) == len(ref["deepest"])  # type: ignore[arg-type]
    assert min(ref["deepest"]) >= 0.05  # type: ignore[call-overload]
