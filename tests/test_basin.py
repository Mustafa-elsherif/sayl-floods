import numpy as np
import pytest

from sayl.basin import basin
from sayl.terrain import drain


def slope() -> np.ndarray:
    r, c = np.mgrid[:41, :60]
    z = (np.abs(r - 20) * 3.0 + (59 - c) * 0.6 + 5).astype(np.float32)
    z[[0, -1]] += 900
    z[:, 0] += 900
    return z


def test_the_basin_of_a_valley() -> None:
    z = slope()
    out = np.zeros(z.shape, dtype=bool)
    out[20, 59] = True
    d = drain(z, out)
    b = basin(d, (20, 50))
    assert b.inside[20, 10] and not b.inside[20, 55]
    assert b.km2 == pytest.approx(d.above[20, 50] * 9e-4)
    assert b.path[20, 50] == 0 and b.hours[20, 50] == 0
    assert b.path[20, 40] == pytest.approx(300)
    assert np.isnan(b.path[20, 55])


def test_water_from_further_comes_later() -> None:
    d = drain(slope(), np.zeros((41, 60), dtype=bool))
    b = basin(d, (20, 50))
    way = b.hours[20, 10:51]
    assert (np.diff(way) < 0).all()


def test_the_hydrograph_holds_all_the_water() -> None:
    d = drain(slope(), np.zeros((41, 60), dtype=bool))
    assert basin(d, (20, 50)).hydrograph().sum() == pytest.approx(1)


def test_a_faster_basin_answers_sooner() -> None:
    d = drain(slope(), np.zeros((41, 60), dtype=bool))
    slow, fast = (np.nanmean(basin(d, (20, 50), v).hours) for v in (1.0, 3.0))
    assert fast < slow
