import numpy as np
import pytest

from sayl.terrain import Ground
from sayl.trace import compare, darker, on_ground, overlap, standing_out, turned


def stripe(degrees: float = 0.0) -> np.ndarray:
    water = np.zeros((101, 101))
    water[49:52, 50:95] = 1.0
    return turned(water, (50, 50), degrees)


EVERYWHERE = np.ones((101, 101), dtype=bool)


def test_a_true_trace_is_found_where_it_is() -> None:
    noise = np.random.default_rng(7).normal(0, 0.02, (101, 101))
    v = compare(noise - 0.05 * stripe(), stripe(), EVERYWHERE, (50, 50))
    assert v.best == 0 and v.rank == 0 and v.straight < -0.03


def test_a_trace_elsewhere_is_not_taken_for_a_success() -> None:
    noise = np.random.default_rng(8).normal(0, 0.02, (101, 101))
    v = compare(noise - 0.05 * stripe(16), stripe(), EVERYWHERE, (50, 50))
    assert v.best == 16 and v.rank > 0


def test_nothing_is_found_in_nothing() -> None:
    ranks = [
        compare(np.random.default_rng(s).normal(0, 1, (101, 101)), stripe(), EVERYWHERE, (50, 50)).rank
        for s in range(20)
    ]
    assert 5 < np.mean(ranks) < 35


def test_a_valley_that_is_damp_all_over_does_not_stand_out() -> None:
    assert np.abs(standing_out(np.full((50, 50), -0.3))).max() == 0
    assert darker(np.full((2, 2), 1900.0, np.float32), np.full((2, 2), 900.0, np.float32)) == pytest.approx(
        np.log(0.5)
    )


def test_a_picture_falls_on_the_right_cells() -> None:
    picture = np.zeros((90, 90))
    picture[30:33, 60:63] = 9.0
    ground = Ground(np.zeros((30, 30), np.float32), 1000.0, 2000.0)
    seen = on_ground(picture, 1000.0, 2000.0, ground, slice(0, 30), slice(0, 30))
    assert np.unravel_index(seen.argmax(), seen.shape) == (10, 20)
    assert seen.max() == pytest.approx(9)


def test_a_flood_that_knows_nothing_holds_no_more_than_its_share() -> None:
    noise = np.random.default_rng(9).normal(0, 0.02, (101, 101))
    knows = overlap(noise - 0.3 * stripe(), stripe(), EVERYWHERE)
    guesses = overlap(noise - 0.3 * stripe(40), stripe(), EVERYWHERE)
    assert knows.inside > 0.95 and knows.times > 10
    assert guesses.times < 5
    assert knows.fan == guesses.fan
