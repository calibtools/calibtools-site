---
seoTitle: "Calibration target mount for tripod and post"
seoDescription: "Mount a calibration target on a tripod head or optical post. 120 mm TPU-lined jaws, 2 to 16 mm, ¼″-20 and 3/8″-16 threads, rear adapter plate included."
summary: "Edge clamp and rear adapter plate that mount your target on a tripod or optical post"
decideSpecs:
  - "Rated static load"
  - "Jaw opening"
  - "Mounting thread"
chips:
  - "¼″-20 and 3/8″-16"
  - "2–16 mm jaws"
  - "Rear plate included"
facts:
  - { label: "Model", value: "CT-ACC-M-FIX1416" }
  - { label: "Rated static load", value: "5 kg (11.0 lb), target vertical and directly edge-clamped" }
  - { label: "Jaw opening", value: "2 – 16 mm between the contact pads" }
  - { label: "Jaw width", value: "120 mm contact width" }
  - { label: "Insertion depth", value: "approx. 19 mm to the bottom pad" }
  - { label: "Mounting thread", value: "3/8″-16 UNC female; ¼″-20 UNC female with the preinstalled bushing" }
  - { label: "Material", value: "6061-T6 aluminum, matte black anodized; TPU pads, nominal Shore 70A" }
  - { label: "Rear adapter plate", value: "ZJ-01, 120 × 250 × 5 mm; for four M4 holes on a 100 × 100 mm square" }
  - { label: "Weight", value: "approx. 374 g clamp alone; 634 g complete (CAD estimates)" }
  - { label: "Operating temperature", value: "−20 to +60 °C (−4 to +140 °F)" }
story: "Mount a calibration target on a tripod head or optical post. The 120 mm wide, TPU-lined jaws grip a blank edge of the target.\n\nFor a compatible aluminum board with a narrow border, use the included rear adapter plate to keep the entire calibration pattern in view."
relatedTargets:
  - { label: "ChArUco, aluminum", href: "/targets/charuco-aluminum/", note: "6 mm boards with the rear M4 holes the adapter plate uses." }
  - { label: "Checkerboard, aluminum", href: "/targets/checkerboard-aluminum/", note: "The simplest pattern, when the whole board stays in view." }
  - { label: "AprilGrid, aluminum", href: "/targets/aprilgrid-aluminum/", note: "Stands still while the sensor rig moves." }
  - { label: "ChArUco, ceramic", href: "/targets/charuco-ceramic/", note: "No mounting holes; check the clear border before you clamp the edge." }
  - { label: "Hand-eye calibration kit", href: "/targets/hand-eye-calibration-kit/", note: "For a board on a robot flange instead of a tripod." }
relatedGuides:
  - { label: "OpenCV camera calibration", href: "/calibacademy/opencv-camera-calibration/", note: "From images to a camera matrix, step by step." }
  - { label: "Why your board is not detected", href: "/calibacademy/corner-detection-troubleshooting/", note: "Simulated limits for blur, tilt and resolution." }
  - { label: "How big should your target be?", href: "/calibacademy/calibration-target-size/", note: "The 60 % fill rule." }
faq:
  - q: "Will the jaws cover part of my calibration pattern?"
    a: "Measure from the edge you plan to clamp to the nearest printed feature. If you have less than about 19 mm of clear border, or too little room to position the jaws accurately, check whether your target accepts the ZJ-01 rear plate."
  - q: "Does a 15 mm honeycomb target fit?"
    a: "A 15 mm panel falls within the jaw opening range. Confirm the panel weight and whether its edge can withstand clamping before use. The edge construction, panel size and mounting orientation all affect stability."
  - q: "Can I use a ceramic or glass target?"
    a: "Check with the target manufacturer that the edge can be clamped. The TPU pads cushion the contact surfaces, but brittle edges can still chip under pressure. Tighten by hand only and keep the target supported during installation and removal."
  - q: "Can I use a larger board if it weighs less than 5 kg?"
    a: "Weight alone does not determine stability. A larger board places more leverage on the clamp and tripod head when disturbed. For a compatibility check, tell us the target material, dimensions, weight, clear border, mounting orientation and support model."
  - q: "Which thread should I use for my tripod?"
    a: "Use the preinstalled bushing for a ¼″-20 stud. Remove it to expose the 3/8″-16 thread in the clamp base."
---

## What the CT-ACC-M-FIX1416 mounting fixture is

The CT-ACC-M-FIX1416 is an edge clamp that mounts a calibration target on a tripod head or optical post. Its 120 mm wide, TPU-lined jaws take targets from 2 to 16 mm thick, and it is rated for a static load of 5 kg (11.0 lb).

The clamp base has a 3/8″-16 UNC thread, and a preinstalled bushing reduces it to ¼″-20 UNC. A ZJ-01 rear adapter plate is included for 6 mm aluminum boards whose pattern runs close to the edge.

## Edge clamping or rear mounting: which method to use

| Mounting method | When to use it | What to check |
|---|---|---|
| Direct edge clamping | The target has a clear border and can be clamped at the edge. No mounting holes are required. | The target thickness, weight and available border along the full jaw width. |
| Rear mounting with the ZJ-01 plate | The pattern extends close to the edge of a compatible 6 mm aluminum target. | The board size, orientation, rear hole spacing and usable thread depth. |

Direct edge clamping requires approximately 19 mm of clear space measured inward from the edge, plus a small allowance for positioning. Check both faces across the full 120 mm contact width.

Keep the jaws clear of the printed pattern, labels and raised features.

Rear mounting places the adapter behind the target. Four M4 screws secure the adapter to the board, and the jaws grip the solid section of the adapter below the board. The clamp stays clear of the printed face.

## Why mount a calibration target on a tripod

A hand-held board moves during the exposure. Even a small shake smears the corners, and a smeared corner is found a fraction of a pixel away from where it is. The [troubleshooting guide](/calibacademy/corner-detection-troubleshooting/) shows how quickly blur costs you detections.

On a tripod the board is still, so you can use a longer exposure and a smaller aperture. You also get both hands free to move the camera, and you can come back to the same setup the next day.

## Load rating and clamping range

The CT-ACC-M-FIX1416 is rated for a static load of 5 kg (11.0 lb). The rating applies to a stationary, vertically mounted target held directly by the jaws.

Rear mounting changes the load on the fixture. Check the complete setup separately for rear mounting, tilted targets or applications involving motion.

The jaws open from 2 to 16 mm between the contact pads and are 120 mm wide. The target edge goes in approximately 19 mm, down to the bottom pad. A knurled knob moves the guided jaw by hand. The fixture works from −20 to +60 °C (−4 to +140 °F).

A 15 mm honeycomb panel falls within the jaw opening range. Confirm the panel weight and whether its edge can withstand clamping before use.

## Tripod and optical post threads

| Parameter | Specification |
|---|---|
| Mounting location | Center of the clamp base |
| Native mounting thread | 3/8″-16 UNC female |
| Mounting thread with the preinstalled bushing | ¼″-20 UNC female |
| Reducing bushing | Removable, slotted, 3/8″-16 UNC male to ¼″-20 UNC female |

## Materials and dimensions

| Parameter | Specification |
|---|---|
| Clamp body and moving jaw | 6061-T6 aluminum, matte black anodized |
| Clamp body dimensions | 120 × 50 × 30 mm, excluding the knob and projecting hardware |
| Overall clamp depth including the knob | 75.75–89.75 mm, depending on jaw opening |
| Adjustment knob | Red anodized aluminum, 30 mm diameter, diamond knurl |
| Adjustment screw | M6 × 1, 304 stainless steel |
| Contact pad material | Black thermoplastic polyurethane (TPU), nominal Shore 70A |
| Jaw pads | Two pads, each 120 × 17.5 × 2 mm |
| Bottom pad | One pad, 120 × 36.6 × 1 mm |

## Weight of the clamp and the adapter plate

| Configuration | Approximate weight |
|---|---|
| Clamp assembly without the bushing or rear mounting hardware | 374 g |
| ZJ-01 rear adapter plate alone | 250 g |
| Complete assembly with the bushing, adapter plate and four mounting screws | 634 g |

Weights are CAD estimates and exclude the calibration target, tripod, hex key and packaging.

## ZJ-01 rear adapter plate

| Parameter | Specification |
|---|---|
| Adapter model | ZJ-01 |
| Material and finish | 6061-T6 aluminum, matte black anodized |
| Width × height × thickness | 120 × 250 × 5 mm |
| Plate construction | Eight vertical through-slots in two rows |
| Required target hole pattern | Four M4 blind tapped holes on a centered 100 × 100 mm square |
| Mounting hardware | Four M4 × 8 mm socket head cap screws |
| Installation tool | 3 mm hex key |
| Target orientation | Landscape, with the long edge horizontal |

## Mounted height with 200 × 150, 300 × 200 and 400 × 300 mm boards

The dimensions below apply to 6 mm aluminum targets with the rear hole pattern specified above, such as our [ChArUco](/targets/charuco-aluminum/), [checkerboard](/targets/checkerboard-aluminum/) and [AprilGrid](/targets/aprilgrid-aluminum/) aluminum boards.

| Target size | Mounted height | Above clamp body | Above knob |
|---|---|---|---|
| 200 × 150 × 6 mm | 276.05 mm | 96.05 mm | 90.55 mm |
| 300 × 200 × 6 mm | 301.05 mm | 71.05 mm | 65.55 mm |
| 400 × 300 × 6 mm | 351.05 mm | 21.05 mm | 15.55 mm |

Target size is width × height × thickness. Mounted height runs from the underside of the clamp base to the top of the target. The two clearances run from the top of the clamp body or knob to the bottom edge of the target.

All dimensions are nominal and exclude the tripod head.

A target with only a 200 × 100 mm rear hole pattern will not fit the ZJ-01 directly. If the target has both hole patterns, use the centered 100 × 100 mm set.

## How to install the fixture and mount a target

### Attach the fixture to the support

1. Secure the tripod or optical post. Check that the support and head can carry the combined weight of the fixture, target and mounting hardware in the intended orientation.

2. For a ¼″-20 stud, leave the bushing in place. For a 3/8″-16 stud, remove the slotted bushing first.

3. Thread the fixture onto the stud. Verify that the base sits flat and that the stud does not lift the bottom pad. Lock the head before fitting the target.

### Mount the target directly

1. Support the target and open the jaws slightly wider than its thickness.

2. Center the clamp along a suitable blank edge. Seat the target against the bottom pad and check that both jaw pads clear the pattern.

3. Tighten the knob by hand while supporting the target. Check for slipping or rotation before gradually releasing your support.

4. If the board moves, support it again and check the seating, pad contact and balance. Avoid applying extra force to compensate for poor seating.

### Mount the target with the rear adapter

1. Check that the back of the target is flat where the adapter will sit. Verify the hole pattern and usable thread depth.

2. Place the flat contact face of the adapter against the back of the target, with the short slots at the top and the long slots at the bottom.

3. Check how far each supplied screw projects through the plate. The recommended projection is 2.8–3.2 mm, with a maximum of 3.5 mm. Confirm that the screws will not bottom out in the target.

4. Start all four screws by hand. Tighten them gradually in a diagonal sequence using the supplied 3 mm hex key. Check that the plate sits flush.

5. Support the board and seat the solid lower end of the adapter against the bottom pad. Tighten the knob by hand and check the assembly for movement.

Support the target before loosening the knob. Do not lift or carry a mounted target by the fixture or the adapter plate.

## What’s in the box

| Item | Quantity |
|---|---|
| CT-ACC-M-FIX1416 clamp with fitted TPU pads | 1 |
| ZJ-01 rear adapter plate | 1 |
| ¼″-20 reducing bushing, preinstalled | 1 |
| M4 × 8 mm socket head cap screws | 4 |
| 3 mm hex key | 1 |

The calibration target, tripod and optical post are sold separately.

## When you need something else

To put a board on a robot flange, the [hand-eye calibration kit](/targets/hand-eye-calibration-kit/) has an adapter plate for that. For a fixed installation with a threaded insert in the back of the board, [ask for a quote](/quote/) and tell us the thread and position.
