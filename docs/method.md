# How it works

From rain on 3,511 square kilometres of mountains to the depth of water at one corner of Nuweiba, in five steps. Each
step says where its numbers are from, and how far they can be trusted.

## 1. The ground

Heights are from [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/), measured by radar from 2011 to
2015, laid on a grid of thirty metres. Where water on it runs to is found with a priority flood from the sea upwards
(Barnes, Lehman and Mulla, 2014). It gives the wadi 3,511 km² above its mouth, and a longest way of 132 km. Published
studies of Wadi Watir have about 3,500 km².

[`terrain.py`](../sayl/terrain.py), [`basin.py`](../sayl/basin.py)

## 2. The rain

The page asks for millimetres over the whole basin, falling evenly for three hours. That is a simple storm and not a
real one: real storms hit a part of the basin. How rare a day is comes from 44 years of
[NASA POWER](https://power.larc.nasa.gov) and a generalised extreme value law whose shape is held at -0.1.

| Once in | Rain in a day | 90 % of redrawn records |
| --- | --- | --- |
| 2 years | 7.5 mm | 6.0 to 9.0 |
| 10 years | 17.4 mm | 13.9 to 20.7 |
| 50 years | 27.8 mm | 22.1 to 33.1 |
| 100 years | 32.8 mm | 26.0 to 39.0 |

A cell of that record is about fifty kilometres wide. It is gentler than a gauge under the storm would be.

[`rain.py`](../sayl/rain.py)

## 3. What runs off

The curve number of the Soil Conservation Service, with 78 for thirsty ground, 85 for ordinary and 92 for soaked. The
range is that of published studies of this basin. It matters more than anything else on the page: thirty millimetres
give 10, 24 or 48 million cubic metres.

[`runoff.py`](../sayl/runoff.py)

## 4. When it comes down

Water creeps down the hillsides at 0.15 m/s. In the channels it runs at 2 m/s at the foot of the basin and slower above,
with the tenth power of the land that drains there. The rain of one moment then passes the mouth over 24 hours, most of
it after 13. Nobody has published a gauge record that we could fit, so the page lets you choose 1.3 or 3 m/s instead.

## 5. Over the fan

The local inertial form of the shallow water equations (Bates, Horritt and Fewtrell, 2010), the form that LISFLOOD-FP
uses, on 400 by 334 cells of thirty metres. The river comes in through three cells at the mouth. The gravel drinks 15 mm
an hour. The solver is written twice: in Python with Numba, and in TypeScript for the page.

It is held against problems whose answers are known on paper ([`test_hydraulics.py`](../tests/test_hydraulics.py)):

| Problem | Result |
| --- | --- |
| A lake at rest over rough ground | moves by less than a billionth of a metre in an hour |
| All water accounted for | to one part in a million |
| A steady river, against Manning's formula, slopes from 0.5 to 3 % | depth within 1 % |
| A broken dam, against Ritter | 16 % too deep at the dam: this form leaves out the momentum that water carries |
| Python against TypeScript, on the real fan | median difference in depth under 1 cm |

Solvers of this form often do not let water run faster than its own waves. The fan falls two to three metres in a
hundred, and with that limit a steady river came out 11 to 60 % too deep. Here the limit is three times as high.

[`hydraulics.py`](../sayl/hydraulics.py), [`flood.ts`](../web/src/flood.ts)

## What changes the answer

One flood of 2.5 million cubic metres, run again with one thing changed. "The same place" is the share of the cells wet
in either run that are wet in both.

| Changed | Wet | The same place | Greatest depth |
| --- | --- | --- | --- |
| nothing | 1.34 km² | | 1.2 m |
| smoother bed, n = 0.025 | 1.21 km² | 90 % | 1.1 m |
| rougher bed, n = 0.05 | 1.47 km² | 91 % | 1.4 m |
| gravel drinks nothing | 1.34 km² | 99 % | 1.3 m |
| gravel drinks 50 mm an hour | 1.31 km² | 98 % | 1.2 m |
| **heights wrong by 1 m**, in patches, four times | 1.8 to 1.9 km² | **19 to 49 %** | 2.9 to 3.8 m |

Where the water goes is a question about the ground, and hardly about anything else. Thirty centimetres of gravel moved
by a bulldozer can matter more than ten million cubic metres. This is why the next page exists: it asks whether this
ground is good enough, and the satellites answer.

Next: [does it go where the model says?](evidence.md)
