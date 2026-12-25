"""The solver against problems whose answers are known on paper."""

import numpy as np
import pytest

from sayl.hydraulics import G, flood


def test_a_lake_at_rest_stays_at_rest() -> None:
    rng = np.random.default_rng(1)
    ground = rng.uniform(0, 3, (30, 40))
    water = np.maximum(2.0 - ground, 0)
    after = flood(ground, 10.0, 3600.0, water=water)
    assert np.abs(after.depth - water).max() < 1e-9


def test_no_water_is_made_or_lost() -> None:
    rng = np.random.default_rng(2)
    ground = np.linspace(20, 0, 60)[None, :] + rng.uniform(0, 0.6, (40, 60))
    gone = np.zeros(ground.shape, dtype=bool)
    gone[:, -1] = True
    run = flood(
        ground,
        30.0,
        4 * 3600.0,
        gone=gone,
        inlet=np.array([[20, 1]]),
        times=np.array([0, 3600, 7200.0]),
        flows=np.array([0, 80, 0.0]),
        soak=10 / 3.6e6,
    )
    assert run.came == pytest.approx(80 * 3600, rel=1e-3)
    assert abs(run.lost(30.0)) < 1e-6 * run.came
    assert run.left > 0 and run.soaked > 0


@pytest.mark.parametrize(("slope", "manning"), [(0.005, 0.03), (0.02, 0.035), (0.03, 0.03), (0.01, 0.05)])
def test_a_steady_river_has_the_depth_that_manning_gives(slope: float, manning: float) -> None:
    """A wide channel of constant slope: q = h^(5/3) sqrt(S) / n."""
    wide, long, dx, q = 5, 200, 20.0, 1.5
    ground = np.repeat((long - np.arange(long))[None, :] * dx * slope, wide, axis=0)
    gone = np.zeros(ground.shape, dtype=bool)
    gone[:, -1] = True
    inlet = np.array([[r, 0] for r in range(wide)])
    run = flood(
        ground,
        dx,
        3 * 3600.0,
        gone=gone,
        inlet=inlet,
        times=np.array([0.0, 1e9]),
        flows=np.array([q * wide * dx, q * wide * dx]),
        manning=manning,
    )
    want = (q * manning / np.sqrt(slope)) ** 0.6
    assert run.depth[2, 60:160] == pytest.approx(want, rel=0.01)


def test_a_broken_dam_is_known_to_be_a_little_deep() -> None:
    """Ritter (1892): over a smooth bed the water at the dam settles at 4/9 of the depth behind it. This form
    of the equations leaves out the momentum that water carries with it, so it is known to come out deeper, by
    about a sixth. The test holds it there, and holds the wave that runs back up the lake to its place."""
    long, dx, deep = 800, 5.0, 4.0
    ground = np.zeros((3, long))
    water = np.zeros_like(ground)
    water[:, : long // 2] = deep
    run = flood(ground, dx, 60.0, water=water, manning=0.001, slow=0.3)
    assert 1.0 < run.depth[1, long // 2] / (4 / 9 * deep) < 1.2
    disturbed = np.flatnonzero(run.depth[1] < deep * 0.99)[0]
    assert (long // 2 - disturbed) * dx == pytest.approx(np.sqrt(G * deep) * 60, rel=0.08)


def test_a_flood_does_not_care_which_way_is_north() -> None:
    rng = np.random.default_rng(3)
    ground = np.hypot(*np.mgrid[-20:21, -20:21]) * 0.4 + rng.uniform(0, 0.2, (41, 41))
    water = np.zeros_like(ground)
    water[2:6, 10:20] = 1.0
    run = flood(ground, 10.0, 900.0, water=water).deepest
    turned = flood(np.rot90(ground).copy(), 10.0, 900.0, water=np.rot90(water).copy()).deepest
    assert np.abs(np.rot90(run) - turned).max() < 1e-9


def test_water_arrives_later_further_down() -> None:
    ground = np.repeat(np.linspace(10, 0, 100)[None, :], 5, axis=0)
    run = flood(
        ground, 20.0, 3600.0, inlet=np.array([[2, 0]]), times=np.array([0, 1e9]), flows=np.array([30.0, 30.0])
    )
    there = run.arrived[2][~np.isnan(run.arrived[2])]
    assert len(there) > 60
    assert (np.diff(there) >= 0).all()


def test_shapes_have_to_agree() -> None:
    with pytest.raises(ValueError, match="the water is"):
        flood(np.zeros((3, 3)), 1.0, 1.0, water=np.zeros((2, 2)))
