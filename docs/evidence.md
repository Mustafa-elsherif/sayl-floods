# Does the water go where the model says?

The model knows the ground, measured between 2011 and 2015, and nothing else. It has not been fitted to any flood. Here
it is held against four that ran later.

![What changed on the fan after four floods, with the model's flood over it](pictures/floods.webp)

## Four floods

For each, the last clear Sentinel-2 picture before it and the first clear one after. The change is the mean of the red
and near-infrared bands, beside that of the 600 metres around each cell. The model's flood is one of a million cubic
metres. It is turned about the mouth of the wadi from 40 degrees one way to 40 the other, in steps of two, and each
time the change of the ground under it is measured again.

| Flood | Pictures | Where the change is greatest | Of what clearly changed, under the model's flood |
| --- | --- | --- | --- |
| October 2026 | 23 October, 12 November | not turned | 46 % |
| March 2023 | 11, 16 March | not turned | 48 % |
| November 2021 | 6, 16 November | not turned | 18 % |
| March 2020 | 6, 16 March | not turned | 14 % |

The model's flood, with the cells beside it, is 7 % of the open fan. Chance would put 7 % of the change there.

```sh
uv run sayl check
```

**How they were chosen.** March 2020 was chosen before anything was computed, because the storm is well known. November
2021 and March 2023 were found by the search below, so they are not a test in themselves: a search for traces under the
model's flood finds traces under the model's flood. **October 2026 is the fairest test of the four.** It was not known
to the author when the model and the measure were written. It was found afterwards, in the
[news](https://almalnews.com/2145594/), and everything was left as it was except for one thing. The measure looked for
darker ground, and this trace is lighter: the next clear picture came two weeks later, and the silt had dried. With the
sign as it was, the test failed. With the sign turned, the change is greatest when the flood is not turned at all.

That flood was larger than the million cubic metres drawn here. One of five million holds 65 % of what changed, on 11 %
of the fan.

## Could it be chance?

The bed of the wadi is there all year. Its stones and shadows can look a little different between any two days, and that
alone would favour a flood that is not turned. So the same question was asked of all 450 pairs of clear pictures in a
row from 2017 to 2025.

- In 115 of them, one in four, the unturned flood had the darkest ground. By itself, "best when not turned" is weak
  evidence.
- How dark it was is another matter. March 2023 is the darkest of the 450, November 2021 the fourth, March 2020 the
  sixth. Two of the others above them are clouds (July 2017, December 2019), and one is a flood seen between clouds
  (April 2018).
- The pairs with four millimetres of rain or more in a day between them, by a record that knows nothing of these
  pictures, are darker than the rest with an area under the curve of 0.82. There are only 13 of them. With two
  millimetres or more, 27 pairs, it is 0.61.

```sh
uv run sayl scan      # about an hour, over the network
```

## What this does not show

- **Not how deep.** A picture says where water ran. No depth, speed or time of arrival here has been checked against a
  measurement, because there is none that is public.
- **Not how much.** Floods of one and of five million cubic metres take nearly the same way.
- **Not everywhere.** The trace is weak near the town, where there are gardens, walls and roads. That is where it would
  matter most.
- **Not the next flood.** After a great flood the gravel has moved. After October 2026 the ground is not quite the ground
  the model has.
