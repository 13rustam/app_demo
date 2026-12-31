# Zhanakorgan field monitor (demo)

A map app for irrigated farming. For every field it shows the crop, plant growth, water need and warnings, together with a weather forecast,
sowing options and a district report. English, Russian and Kazakh.

**The map is real, the values are invented.** Field outlines, canals, river and borders show Zhanakorgan district, Kazakhstan. Crops, satellite curves,
warnings, yields, water volumes and canal sections to inspect are simulated by `data_script/make_demo_data.py`. They are not results of any study and
say nothing about a real farm, field or canal. Only the weather forecast is real (Open-Meteo).

![Map of Zhanakorgan with invented crops](screenshots/1_map.png)
![A field with its season curve and a warning](screenshots/2_field.png)
![District report with invented figures](screenshots/3_report.png)

## How the original works
The original app uses real satellite data and registers of the district. These data are not public.

- **Crops:** classified for each field from Sentinel-2 images and Sentinel-1 radar
- **Warnings:** each field is compared with other fields of the same crop at the same time (NDVI, Landsat surface temperature)
- **Water need:** modelled from weather, FAO-56 crop coefficients and field losses
- **Sowing options:** a score from crop rotation, water need, distance to a canal and salinity; the points are a first proposal

## Who made it
Idea, data and methods: Rustam Rakhmetov. The program was built with the help of AI tools (Claude).

## Files
| Folder | Content |
| --- | --- |
| `docs` | the finished app, served by GitHub Pages |
| `src` | the screens (TypeScript, React, MapLibre) |
| `data_script` | the Python script that makes the example data |

Open `docs/index.html` in a browser, or build it again: `npm install`, then `npm run build`.

All rights reserved. District borders: UNHCR 2023. Satellite background: Sentinel-2 cloudless 2020 by EOX, CC BY-NC-SA 4.0. Weather data: Open-Meteo, CC BY 4.0. Notices of the used libraries: `docs/app.js.LEGAL.txt`.
