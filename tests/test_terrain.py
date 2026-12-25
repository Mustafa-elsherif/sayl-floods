import numpy as np
import pytest

from sayl.terrain import DX, Ground, drain, tiles


def nowhere(z: np.ndarray) -> np.ndarray:
    """No sea: water leaves over the edges alone."""
    return np.zeros(z.shape, dtype=bool)


def test_everything_reaches_an_edge_even_from_a_hollow() -> None:
    z = np.random.default_rng(4).uniform(0, 100, (60, 80)).astype(np.float32)
    z[20:30, 20:30] = -50
    d = drain(z, nowhere(z))
    for start in range(0, z.size, 37):
        i, steps = start, 0
        while d.to[i] >= 0:
            j = d.to[i]
            assert d.filled.ravel()[j] <= d.filled.ravel()[i]
            i, steps = j, steps + 1
            assert steps < z.size
        r, c = divmod(i, z.shape[1])
        assert r in (0, z.shape[0] - 1) or c in (0, z.shape[1] - 1)


def test_all_the_cells_come_out_somewhere() -> None:
    z = np.random.default_rng(5).uniform(0, 100, (40, 50)).astype(np.float32)
    d = drain(z, nowhere(z))
    assert d.above.ravel()[d.to < 0].sum() == z.size
    assert sorted(d.order) == list(range(z.size))


def test_a_valley_gathers_both_its_sides() -> None:
    r, c = np.mgrid[:51, :60]
    z = (np.abs(r - 25) * 2.0 + (59 - c) * 0.5 + 10).astype(np.float32)
    out = np.zeros(z.shape, dtype=bool)
    out[25, 59] = True
    z[[0, -1]] += 500
    z[:, 0] += 500
    d = drain(z, out)
    assert d.above[25, 58] > 0.7 * 49 * 58


def test_a_place_and_its_cell_are_the_same_place() -> None:
    g = Ground(np.zeros((10, 10), np.float32), 655500.0, 3215000.0)
    for rc in ((0, 0), (3, 7), (9, 9)):
        assert g.cell(*g.place(*rc)) == rc
    assert g.place(0, 0) == (655500 + DX / 2, 3215000 - DX / 2)


def test_ground_is_kept_as_it_was(tmp_path) -> None:  # type: ignore[no-untyped-def]
    g = Ground(np.arange(12, dtype=np.float32).reshape(3, 4), 1.5, 2.5)
    g.save(tmp_path / "a" / "g.npz")
    h = Ground.load(tmp_path / "a" / "g.npz")
    assert (h.z == g.z).all() and (h.left, h.top) == (1.5, 2.5)


@pytest.mark.parametrize(("box", "many"), [((33.75, 28.75, 34.75, 29.95), 4), ((34.0, 29.0, 35.0, 30.0), 1)])
def test_the_tiles_of_a_box(box: tuple[float, float, float, float], many: int) -> None:
    found = tiles(*box)
    assert len(found) == many
    assert "Copernicus_DSM_COG_10_N29_00_E034_00_DEM" in found
