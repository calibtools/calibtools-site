---
seoTitle: "HALCON calibration plate, aluminum"
seoDescription: "HALCON calibration plate in the gen_caltab layout: equal marks, black frame, corner triangle. Made to your .descr or mark count. Aluminum, 200–800 mm."
summary: "HALCON plate in the gen_caltab layout, made to your .descr file or mark count"
decideSpecs:
  - "Feature position tolerance"
  - "Substrate"
  - "Flatness"
chips:
  - "±0.3 mm + 0.2 mm/m"
  - "6 mm"
  - "200–800 mm"
story: "If your line runs HALCON, the plate has to be one that find_caltab can locate: equal black marks in a regular grid, inside a black frame with a triangle in one corner. That is the layout gen_caltab describes, and it is how we make this plate.\n\nSend us your .descr file, or the number of marks and the mark distance, and we print the plate to it. You get a .descr file in the same format back with the plate. It is made to order; we confirm the layout with you before printing."
relatedTargets:
  - { label: "Circle grid, aluminum", href: "/targets/circlegrid-aluminum/", note: "Plain dot grids for OpenCV findCirclesGrid." }
  - { label: "Checkerboard, aluminum", href: "/targets/checkerboard-aluminum/", note: "Usable in HALCON as a point-based object." }
  - { label: "ChArUco, aluminum", href: "/targets/charuco-aluminum/", note: "When the board is often partly hidden." }
  - { label: "Hand-eye calibration kit", href: "/targets/hand-eye-calibration-kit/", note: "For calibrate_hand_eye on a robot." }
  - { label: "¼″ mounting fixture", href: "/targets/mounting-fixture/", note: "Clamps boards up to 600 × 400 mm onto a tripod or lab post." }
relatedGuides:
  - { label: "How big should your target be?", href: "/calibacademy/calibration-target-size/", note: "The 60 % fill rule." }
  - { label: "Aluminum, ceramic or glass", href: "/calibacademy/aluminum-ceramic-or-glass/", note: "What a board at the limit of its tolerance does to the camera model." }
  - { label: "What reprojection error tells you", href: "/calibacademy/reprojection-error/", note: "And what a low value can hide." }
  - { label: "Which software reads which target?", href: "/calibacademy/calibration-software-target-compatibility/", note: "HALCON plates, point objects and the other programs." }
faq:
  - q: "Will find_caltab find this plate?"
    a: "Yes. It has the layout gen_caltab describes: equal black circular marks in a regular grid on a white field, a black frame around the grid, and a black triangle in one corner that tells HALCON which way round the plate is. A plain dot grid without frame and triangle is not found."
  - q: "Can you make the plate to my existing .descr file?"
    a: "Yes. Send us the .descr file your program loads and we print the plate exactly as it describes: mark positions, mark size, frame and triangle. We confirm the layout with you before printing, and a .descr file in the format gen_caltab writes comes back with the plate."
  - q: "I am starting fresh. Which layout should I take?"
    a: "Tell us the board size and how many marks you want; we set the mark distance so the plate fills the board and send you the drawing to confirm. As an example, the 400 × 300 mm board takes 9 × 7 marks 30 mm apart, 15 mm in diameter. The mark diameter is half the mark distance, the usual ratio."
  - q: "Do you make plates with hexagonally arranged marks?"
    a: "As a custom order. The newer HALCON layout with a .cpd file is not a standard item; tell us which one you use when you ask for a quote."
  - q: "Which operators do I use with it?"
    a: "Load the description file with set_calib_data_calib_object and call find_calib_object for every image, then calibrate_cameras. For a camera on a robot the same observations feed calibrate_hand_eye. Older programs with find_caltab and find_marks_and_pose work with the same plate and file."
  - q: "When is a printed aluminum plate not accurate enough?"
    a: "When your field of view is so small that a few tenths of a millimeter cover more than a pixel. On aluminum plate the marks are within ±0.3 mm + 0.2 mm/m of the nominal grid at 20 °C, and HALCON takes the mark positions from the description file as exact."
---

## What makes a plate a HALCON plate

HALCON finds its own calibration plates automatically, but only plates laid out the way its operators expect. For plates with rectangularly arranged marks, that layout is the one `gen_caltab` describes.

- Black circular marks, all the same size, in a regular grid on a white field.
- A black frame around the grid. `find_caltab` looks for the bright field inside this frame.
- A black triangle in one corner of the frame. It tells HALCON which way round the plate is.

A plain dot grid without the frame and the triangle is not found. If you only need dots for OpenCV, the [circle grid](/targets/circlegrid-aluminum/) is the plate for that.

## Your layout, or ours

Plates in use differ in the number of marks and their spacing, and your HALCON program is written for one of them. So this plate is made to your layout.

**You already have a description file.** Send us the `.descr` file your program loads. We print the plate exactly as the file describes it: mark positions, mark size, frame and triangle.

**You are starting fresh.** Tell us the board size and how many marks you want. We set the mark distance so the plate fills the board and send you the drawing to confirm.

Either way you get a `.descr` file with the plate, in the format `gen_caltab` writes.

## Choosing a size

Five board sizes, with a layout that fits each as an example. The mark diameter is half the mark distance, the usual ratio.

**[200 × 150 mm](#CT-HAL-A-200X150-STD)**: for example 7 × 5 marks, 18 mm apart, 9 mm in diameter.

**[300 × 200 mm](#CT-HAL-A-300X200-STD)**: for example 9 × 6 marks, 22 mm apart, 11 mm in diameter.

**[400 × 300 mm](#CT-HAL-A-400X300-STD)**: for example 9 × 7 marks, 30 mm apart, 15 mm in diameter.

**[600 × 400 mm](#CT-HAL-A-600X400-STD)**: for example 11 × 7 marks, 45 mm apart, 22.5 mm in diameter.

**[800 × 600 mm](#CT-HAL-A-800X600-STD)**: for example 11 × 8 marks, 60 mm apart, 30 mm in diameter.

Pick the board so that it fills a good part of the image at your working distance; the [target size guide](/calibacademy/calibration-target-size/) and the [FOV calculator](/tools/fov/) help with that.

More marks give more points per image, as long as each mark is still large enough in the image to be measured well.

## Using it in HALCON

Load the description file into a calibration data model with `set_calib_data_calib_object`, then call `find_calib_object` for every image. That one operator finds the plate, extracts the marks and stores them.

`calibrate_cameras` then solves for the camera parameters, lens distortion included. For a camera on a robot, the same observations feed `calibrate_hand_eye`.

In older programs the three steps are separate: `find_caltab`, `find_marks_and_pose`, then the calibration. The plate and the file work with both.

## Printed size and the description file

HALCON takes the mark positions from the description file, so the file has to match the plate you hold. On aluminum plate the marks are within ±0.3 mm + 0.2 mm/m of the nominal grid at 20 °C.

Every plate is measured before it ships. If your field of view is so small that a few tenths of a millimeter cover more than a pixel, a printed aluminum plate is the wrong tool; the [substrate guide](/calibacademy/aluminum-ceramic-or-glass/) shows where that point is.

## Material and mounting

The board is 6 mm aluminum plate with a matte direct UV print, black on white. Matte matters here: a glossy reflection inside the frame breaks the bright field HALCON looks for.

Every board has M4 threaded holes on the rear, centered on the board: four on a 100 × 100 mm square on every size, and four more on a 200 × 100 mm rectangle on 400 × 300 mm and larger. The holes are blind; a screw may enter the board by no more than 3.5 mm.

Boards up to 600 × 400 mm can be clamped by the edge with the [mounting fixture](/targets/mounting-fixture/); the 800 × 600 mm board is above its 5 kg rating.

## What we cannot offer yet

Plates with hexagonally arranged marks, the newer HALCON layout with a `.cpd` file, are a custom order. Tell us which one you use when you [ask for a quote](/quote/?product=HALCON%20calibration%20plate).
