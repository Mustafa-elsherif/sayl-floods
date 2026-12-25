# Sayl · سيل

**Rain on the mountains of Sinai, and where its flood runs through Nuweiba.**

[**Open it**](https://mustafa-elsherif.github.io/sayl-floods/?lang=en) · [بالعربية](README.ar.md) · [How it works](docs/method.md) · [Does it work?](docs/evidence.md)

[![Nuweiba from space, with a brown flood in two branches from the mouth of the wadi to the sea, and a rain gauge that sets how much it rains](docs/pictures/page.webp)](https://mustafa-elsherif.github.io/sayl-floods/?lang=en)

A flash flood gives a town a few hours. It rains on mountains a hundred kilometres away, under a sky that is clear at the
beach, and then 3,511 square kilometres of rock send their water down one valley.

Pull the rain gauge up. The page works out how much water comes down Wadi Watir and runs it over the real ground of
Nuweiba, cell by cell, in your browser. Mark your house, and it says when the water reaches it and how high. Build a bank
or dig a channel, and see where the water goes instead.

## Does the water really go there?

![What changed on the fan after four floods, seen by satellite, with the model's flood over it](docs/pictures/floods.webp)

The model knows the ground as it was measured from space between 2011 and 2015, and no flood at all. These are four floods
that ran years later, and the orange line is where the model puts one.

![Did the ground change where the model put water?. Share of the change seen from space that lies under the model’s flood. By chance it would be 7%.](docs/diagrams/results.webp)

| Flood | Of what changed, under the model's flood | If it were chance |
| --- | --- | --- |
| October 2026 | 46 % | 7 % |
| March 2023 | 48 % | 7 % |
| November 2021 | 18 % | 7 % |
| March 2020 | 14 % | 7 % |

Turn the model's flood about the mouth of the wadi by as little as two degrees, and the match is worse for every one of
them. What this proves and what it does not, with 450 pairs of satellite pictures as a control:
[docs/evidence.md](docs/evidence.md).

## What it is not

**It is not a warning.** It does not know what the sky is doing. If you hear a warning of floods, follow the authorities
and stay out of the beds of wadis.

- Where the water goes has been checked. **How deep, how fast and when has not**, because no measurements are public.
- How much water a storm brings is a wide guess: 10 to 48 million cubic metres from the same thirty millimetres.
- **The dams are not in it.** They can hold about 33 million cubic metres,
  [says the ministry](https://almalnews.com/2145594/), and held 13 million in October 2026.

## How it works

![How it works. Rain: Over 3,511 km² of mountains. Runoff: Thirsty, ordinary or soaked ground. The wadi: How soon the water comes, and how high the peak. Shallow water: Solved on the real ground of the fan. Satellite: Held against what the floods really changed.](docs/diagrams/how-it-works.webp)

## Run it

```sh
git clone https://github.com/Mustafa-elsherif/sayl-floods && cd sayl-floods
cd web && npm ci && npm run dev        # the page

uv sync                                # the model, in Python
uv run sayl run --volume 5             # five million cubic metres over the fan
uv run sayl check                      # hold it against the four floods, from the satellite archive
```

| | |
| --- | --- |
| [`sayl/`](sayl) | Ground, basin, rain, runoff, the flood solver, and the comparison with satellites |
| [`web/`](web) | The page, and the same solver in TypeScript, about three kilobytes in a worker |
| [`tests/`](tests), [`web/test`](web/test), [`web/e2e`](web/e2e) | Answers known on paper, Python against TypeScript, and the page in three browsers |

## Credits

Heights: Copernicus DEM, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by
the European Union and ESA, all rights reserved. Pictures contain modified Copernicus Sentinel data 2020–2026. Rain: NASA
POWER. Typeface: [Cairo](https://github.com/Gue3bara/Cairo), SIL Open Font License.

The code is under the [MIT licence](LICENSE). Made by [Mustafa ElSherif](https://github.com/Mustafa-elsherif).
