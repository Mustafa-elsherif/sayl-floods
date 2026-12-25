import numpy as np
import pytest

from sayl.fan import MOUTH, Fan, wave
from sayl.satellite import FAN
from sayl.terrain import DX, Ground


@pytest.fixture(scope="module")
def fan() -> Fan:
    """A smooth cone that comes out of a mountain wall and goes into the sea."""
    left, top = FAN[0] - 300, FAN[3] + 300
    rows, cols = 430, 360
    r, c = np.mgrid[:rows, :cols]
    x, y = left + (c + 0.5) * DX, top - (r + 0.5) * DX
    far = np.hypot(x - MOUTH[0], y - MOUTH[1])
    z = 40 - far * 0.012
    z[x < MOUTH[0]] = 300
    z[np.hypot(x - MOUTH[0], y - MOUTH[1]) < 60] = 40
    return Fan.of(Ground(z.astype(np.float32), left, top))


def test_the_mouth_is_on_dry_ground(fan: Fan) -> None:
    assert fan.ground.shape == (400, 333) or fan.ground.shape == (400, 334)
    assert not fan.sea[tuple(fan.inlet.T)].any()
    assert fan.sea.any()


def test_the_wave_holds_its_volume() -> None:
    t, q = wave(2.5e6)
    assert np.trapezoid(q, t) == pytest.approx(2.5e6)


def test_the_flood_reaches_the_sea_and_is_all_accounted_for(fan: Fan) -> None:
    run = fan.run(*wave(2e6), until=10 * 3600)
    assert run.left > 0.3 * run.came
    assert abs(run.lost(DX)) < 1e-6 * run.came
    assert run.deepest[fan.sea].max() == 0


def test_the_ground_for_the_trace_is_on_the_fan(fan: Fan) -> None:
    where = fan.open_ground()
    assert where.sum() > 5000
    assert not (where & fan.sea).any()
    assert not where[:, : fan.mouth[1]].any()
