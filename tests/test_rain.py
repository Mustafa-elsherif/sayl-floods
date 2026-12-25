import json

import numpy as np
import pytest

from sayl.rain import rarity, read, worst_of_each_year
from sayl.runoff import arrive, runoff, volume


def test_the_curve_number_as_the_handbook_has_it() -> None:
    # National Engineering Handbook, part 630, chapter 10: 4 inches on curve number 80 give 2.04 inches.
    assert runoff(4 * 25.4, 80) / 25.4 == pytest.approx(2.04, abs=0.01)


def test_the_ground_drinks_first() -> None:
    assert runoff(5, 80) == 0
    assert runoff(50, 100) == pytest.approx(50)
    rain = np.linspace(0, 100, 50)
    assert (np.diff(runoff(rain, 85)) >= 0).all() and (runoff(rain, 85) <= rain).all()


def test_no_such_curve() -> None:
    with pytest.raises(ValueError, match="curve number"):
        runoff(10, 0)


def test_what_comes_down_is_what_ran_off() -> None:
    rain, shares = np.array([5, 12, 20, 3.0]), np.array([0.1, 0.5, 0.3, 0.1])
    river = arrive(rain, 85, 3500, shares)
    assert river.sum() * 1800 == pytest.approx(volume(40, 85, 3500))
    assert len(river) == 7


def test_rain_on_wet_rock_gives_more() -> None:
    river = arrive([20, 20], 85, 100, [1.0])
    assert river[1] > 2 * river[0]


def test_an_autumn_storm_belongs_to_the_next_year(tmp_path) -> None:  # type: ignore[no-untyped-def]
    from datetime import date, timedelta

    every = [date(2015, 9, 1) + timedelta(days=k) for k in range(366 + 365 + 100)]
    fell = {f"{d:%Y%m%d}": [0.0, 1.0] for d in every}
    fell |= {"20160831": [1.0, 3.0], "20161201": [30.0, 50.0], "20170901": [90.0, 90.0]}
    f = tmp_path / "rain.json"
    f.write_text(json.dumps(fell))
    # The year that begins in September 2017 is only there in part, and does not count.
    assert worst_of_each_year(*read(f)) == {2016: 2.0, 2017: 40.0}


def test_rarer_rain_is_heavier_and_less_sure() -> None:
    from scipy.stats import genextreme

    seen = genextreme.rvs(-0.1, 8, 4, size=45, random_state=np.random.default_rng(6))
    r = rarity(seen, draws=200)
    assert list(r.mm) == sorted(r.mm)
    wide = np.array(r.high) - np.array(r.low)
    assert (np.diff(wide) > 0).all()
    truth = genextreme.ppf(0.9, -0.1, 8, 4)
    assert r.low[2] < truth < r.high[2]
