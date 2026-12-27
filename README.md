# Village Drone

One pair of drones for a whole village. A farmer books in the app, chooses the part of the field that needs help, and pays. Then **Megha** flies over that part only and finds the yellow plants, and **Aakash** sprays only those. Both go back to one charging station.

**[Try it in your browser](https://deepan-ragunandhan.github.io/village-drone/)**

![Megha scanning the booked part of a field, with the app beside it](docs/scanning.jpg)

> **Status:** a working simulator and booking app. It has not flown real drones, and payments are a demo. Megha and Aakash are named after the two drones our college team built for NIDAR 2026. This software is not connected to them yet.

## How it works

```mermaid
flowchart LR
  A[Book: farmer, part of the field, time] --> B{Paid?}
  B -- No --> L[Drones stay locked]
  B -- Yes --> C[Megha photographs only that part]
  C --> D[Yellow plants are marked]
  D --> E{Calm enough to spray?}
  E -- No --> W[Aakash waits on its pad]
  W --> E
  E -- Yes --> F[Aakash sprays only the yellow spots]
  F --> G[Both charge at the station]
```

1. **Book.** Pick a farmer, tap the parts of the field, pick a free time. One time goes to one farmer, because the village shares the drones.
2. **Pay.** The drones check the booking before every flight. No payment for the full amount means no take-off.
3. **Scan.** Megha flies rows over the booked parts. Everything outside is blacked out in each photo before the detector sees it.
4. **Find yellow.** Each photo is checked by colour, square metre by square metre. Soil, shadow and dry straw are ignored.
5. **Spray.** Aakash flies 4 m wide passes and runs its pump only over yellow spots. A pass stays off if any part of its width would leave the booked area, or come close to the pond or a house.
6. **Charge.** If a battery runs low or the tank is empty, the drone goes home, charges or refills, and carries on from the same spot.

## Try these in the simulator

- **Drain the battery** while a drone is working, and watch it leave, charge and come back.
- **Strong wind** keeps Aakash on the ground, or brings it home.
- Open **Today** and try to send the drones to a farmer who has not paid.
- Book only one part of a field and see the black areas in Megha's photos.
- Download the **flight plans** and open them in Mission Planner.

## Results

80 simulated bookings of whole fields (`npm run try`):

| | |
|---|---|
| Spray used | 0.68 litres an acre |
| Spraying the whole field at the same dose | 10.12 litres an acre |
| Yellow squares found | 91.5% |
| Marked yellow and really yellow | 100% |
| Marked squares left to spray by hand | 7.9% |
| Camera or pump on outside the booked area | 0 times |

The photos are drawn by the simulator, so real crops will be harder. How much spray is saved depends on how much of the field is yellow: here about 3% is clearly yellow. Yellow leaves can also mean too little nitrogen or too much water, so a person should confirm the cause before spraying.

## The code

| File | What it does |
|---|---|
| [`web/core/bookings.js`](web/core/bookings.js) | Times, prices, payments, and the "no payment, no flight" rule |
| [`web/core/plan.js`](web/core/plan.js) | Rows for the camera and passes for the sprayer |
| [`web/core/crop.js`](web/core/crop.js) | The crop, and the photo with everything outside blacked out |
| [`web/core/detect.js`](web/core/detect.js) | Finds yellow plants in a photo |
| [`web/core/service.js`](web/core/service.js) | Flies both drones, watches battery, tank and wind |
| [`web/core/ardupilot.js`](web/core/ardupilot.js) | Writes the flight as an ArduPilot mission |
| [`web/core/village.js`](web/core/village.js) | The map. Change this to use another village |
| [`web/scene.js`](web/scene.js), [`web/main.js`](web/main.js) | The 3D view and the app |

No build step and no packages to install:

```
cd web
python -m http.server 8000
```

Then open http://localhost:8000. Run the tests with `npm test` (Node 22 or newer).

## Numbers it assumes

These are estimates for drones of this size, not measurements.

| | Megha | Aakash |
|---|---|---|
| Weight | 1.4 kg | 15 kg, plus up to 10 litres |
| Working height | 12 m | 2 m above the crop |
| Working speed | 6 m/s | 2 m/s |
| Battery | 77 Wh | 1,000 Wh |
| Width covered | 10 m between rows | 4 m |

Other settings: 2.5 ml of mix per square metre, a full charge in 30 minutes, 20% of the battery never used for work, no spraying above 3 m/s wind, 12 m from water or 15 m from a house. The pesticide label and local rules always come first.

## Before real drones

- A shared server, so all farmers see the same bookings. Today they stay in your browser and reset when you reload.
- A real payment service that confirms payments to the server, never only to the phone.
- Surveyed field borders. The village and its position are made up. Set your own `HOME` in `village.js`.
- A detector trained and tested on real crop photos.
- Test flights with a trained pilot, and the approvals India asks for. See the government's [guidance on drones for spraying](https://pib.gov.in/PressReleasePage.aspx?PRID=1783937).
- In ArduPilot, the sprayer only runs above a minimum speed (`SPRAY_SPEED_MIN`, 1 m/s by default). Aakash sprays while moving at 2 m/s for this reason. The pump rate still has to be calibrated.

## Licence

MIT. Made by [Deepan Ragunandhan](https://deepan-ragunandhan.deepan-portfolio.workers.dev). The 3D view uses [three.js](https://threejs.org) (MIT).
