/**
 * Guide figures.
 *   pnpm guides:figures            writes the SVG files under src/assets/guides/
 *   pnpm guides:figures --pngs     renders the partial-view test images to out/partial-view/ for
 *                                  docs/content/experiments/partial-view-detect.py, which writes
 *                                  src/data/partial-view-detection.json (run it before the first command)
 */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { renderPatternSvg } from '../src/lib/patterns';
import { patternExtent } from '../src/lib/pageLayout';
import { PARTIAL_VIEW_CASES, PARTIAL_VIEW_VISIBLE, PARTIAL_VIEW_MARGIN, partialViewFigureSvg, usafFigureSvg, usafThreeBarsFigureSvg, opencvStepsFigureSvg, kalibrFrameFigureSvg, multiBoardFigureSvg, boardPlacementFigureSvg, stereoDepthFigureSvg, stereoFigureRows, type PlacementData, handEyeRotationFigureSvg, handEyeRotationRows, HAND_EYE_ROTATION_CASES, cameraImuMotionFigureSvg, cameraImuMotionRows, lidarUsableFigureSvg, printDefectFigureSvg, printDefectRowsFromGuide, hiddenErrorFigureSvg, reprojectionRows, coverageFigureSvg, handEyeFigureSvg, cornerSizeTiltRows, cornerSizeTiltFigureSvg, thermalModelErrorFigureSvg, tofSweepFigureSvg, tofSweepRows, thermalModelErrorRows, lidarCameraFigureSvg, boardMotionFigureSvg, boardMotionRowsFromGuide, substrateFigureSvg, substrateRowsFromGuide, sameIdsFigureSvg, imageCountFigureSvg, imageCountRowsFromGuide, boardTiltFigureSvg, boardTiltRowsFromGuide, distortionModelFigureSvg, distortionModelRows, fisheyeFigureSvg, fisheyeRows, type PartialViewData, type SameIdsData, lineScanStripFigureSvg, refocusFigureSvg, refocusRows, stereoFisheyeDepthFigureSvg, stereoFisheyeFigureRows, halfTurnFigureSvg, halfTurnFigureRows, temperatureFigureSvg, temperatureRows, workingDistanceFigureSvg, workingDistanceRows, defocusFigureSvg, defocusRows, refineFigureSvg, refineRows, windowFigureSvg, windowRows } from '../src/lib/guideFigures';

if (process.argv.includes('--pngs')) {
  const pxPerMm = 6, m = PARTIAL_VIEW_MARGIN;
  mkdirSync('out/partial-view', { recursive: true });
  const list = PARTIAL_VIEW_CASES.map((c) => {
    const { bw, bh } = patternExtent(c.spec);
    const W = m + bw * PARTIAL_VIEW_VISIBLE, H = bh + 2 * m; // the frame ends where the board is cut
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${renderPatternSvg(c.spec, m, m)}</svg>`;
    writeFileSync(`out/partial-view/${c.key}.png`, new Resvg(svg, { fitTo: { mode: 'width', value: Math.round(W * pxPerMm) } }).render().asPng());
    return { key: c.key, type: c.spec.type, rows: c.spec.rows, cols: c.spec.cols, square: c.spec.square, marker: c.spec.marker, dict: c.spec.dict, borderBits: c.spec.borderBits ?? null, margin: m, pxPerMm, visible: PARTIAL_VIEW_VISIBLE };
  });
  writeFileSync('out/partial-view/list.json', JSON.stringify(list, null, 1));
  console.log('wrote out/partial-view/*.png');
} else {
  mkdirSync('src/assets/guides', { recursive: true });
  const data = JSON.parse(readFileSync('src/data/partial-view-detection.json', 'utf8')) as PartialViewData;
  writeFileSync('src/assets/guides/partial-view-detection.svg', partialViewFigureSvg(data));
  writeFileSync('src/assets/guides/usaf-1951-groups-0-3.svg', usafFigureSvg());
  writeFileSync('src/assets/guides/kalibr-aprilgrid-frame.svg', kalibrFrameFigureSvg());
  writeFileSync('src/assets/guides/multi-board-id-ranges.svg', multiBoardFigureSvg());
  writeFileSync('src/assets/guides/same-ids-detection.svg', sameIdsFigureSvg(JSON.parse(readFileSync('src/data/same-ids-detection.json', 'utf8')) as SameIdsData));
  writeFileSync('src/assets/guides/board-middle-vs-moved.svg', boardPlacementFigureSvg(JSON.parse(readFileSync('src/data/target-size-placement.json', 'utf8')) as PlacementData));
  writeFileSync('src/assets/guides/print-defects-rms-vs-model-error.svg', printDefectFigureSvg(printDefectRowsFromGuide(readFileSync('src/content/guides/printed-target-costs-half-a-pixel.md', 'utf8'))));
  writeFileSync('src/assets/guides/rms-vs-true-error.svg', hiddenErrorFigureSvg(reprojectionRows(JSON.parse(readFileSync('docs/content/experiments/reprojection-error/results/sessions.json', 'utf8')).results)));
  writeFileSync('src/assets/guides/view-coverage.svg', coverageFigureSvg());
  writeFileSync('src/assets/guides/hand-eye-arrangements.svg', handEyeFigureSvg());
  writeFileSync('src/assets/guides/hand-eye-rotation-vs-error.svg', handEyeRotationFigureSvg(handEyeRotationRows(JSON.parse(readFileSync('docs/content/experiments/hand-eye/results/sessions.json', 'utf8')).cases, HAND_EYE_ROTATION_CASES)));
  writeFileSync('src/assets/guides/camera-imu-motion-vs-error.svg', cameraImuMotionFigureSvg(cameraImuMotionRows(JSON.parse(readFileSync('docs/content/experiments/camera-imu/results/recordings.json', 'utf8')).cases)));
  writeFileSync('src/assets/guides/lidar-holes-found-by-distance.svg', lidarUsableFigureSvg(JSON.parse(readFileSync('docs/content/experiments/lidar-camera/results/detect.json', 'utf8')).rows));
  writeFileSync('src/assets/guides/charuco-corners-by-size-and-tilt.svg', cornerSizeTiltFigureSvg(cornerSizeTiltRows(JSON.parse(readFileSync('docs/content/experiments/corner-detection/results/rows.json', 'utf8')).rows)));
  writeFileSync('src/assets/guides/thermal-model-error-by-method.svg', thermalModelErrorFigureSvg(thermalModelErrorRows(JSON.parse(readFileSync('docs/content/experiments/thermal-camera/results/results.json', 'utf8')).calibration)));
  writeFileSync('src/assets/guides/line-scan-strip-residuals.svg', lineScanStripFigureSvg(JSON.parse(readFileSync('docs/content/experiments/line-scan/results/results.json', 'utf8')).strip.first_run_residuals_mm));
  writeFileSync('src/assets/guides/tof-depth-error-by-distance.svg', tofSweepFigureSvg(tofSweepRows(JSON.parse(readFileSync('docs/content/experiments/tof-depth/results/results.json', 'utf8')).sweep)));
  writeFileSync('src/assets/guides/lidar-camera-target-two-views.svg', lidarCameraFigureSvg());
  writeFileSync('src/assets/guides/opencv-steps-views-vs-model-error.svg', opencvStepsFigureSvg(JSON.parse(readFileSync('docs/content/experiments/opencv-steps/results/sessions.json', 'utf8')).results));
  writeFileSync('src/assets/guides/usaf-three-bars-by-bar-width.svg', usafThreeBarsFigureSvg(JSON.parse(readFileSync('docs/content/experiments/usaf-reading/results/looks.json', 'utf8'))));
  writeFileSync('src/assets/guides/board-motion-rms-vs-model-error.svg', boardMotionFigureSvg(boardMotionRowsFromGuide(readFileSync('src/content/guides/how-still-calibration-board.md', 'utf8'))));
  writeFileSync('src/assets/guides/substrate-rms-vs-model-error.svg', substrateFigureSvg(substrateRowsFromGuide(readFileSync('src/content/guides/aluminum-ceramic-or-glass.md', 'utf8'))));
  writeFileSync('src/assets/guides/image-count-rms-vs-model-error.svg', imageCountFigureSvg(imageCountRowsFromGuide(readFileSync('src/content/guides/how-many-calibration-images.md', 'utf8'))));
  writeFileSync('src/assets/guides/stereo-depth-error-by-session.svg', stereoDepthFigureSvg(stereoFigureRows(JSON.parse(readFileSync('docs/content/experiments/stereo/results/sessions.json', 'utf8')).cases)));
  writeFileSync('src/assets/guides/board-tilt-rms-vs-model-error.svg', boardTiltFigureSvg(boardTiltRowsFromGuide(readFileSync('src/content/guides/calibration-board-tilt-angle.md', 'utf8'))));
  writeFileSync('src/assets/guides/distortion-model-rms-vs-model-error.svg', distortionModelFigureSvg(distortionModelRows(JSON.parse(readFileSync('docs/content/experiments/distortion-model/results/sessions.json', 'utf8')).cases)));
  writeFileSync('src/assets/guides/fisheye-rms-vs-model-error.svg', fisheyeFigureSvg(fisheyeRows(JSON.parse(readFileSync('docs/content/experiments/fisheye-calibration/results/sessions.json', 'utf8')).cases)));
  writeFileSync('src/assets/guides/stereo-fisheye-depth-error-by-session.svg', stereoFisheyeDepthFigureSvg(stereoFisheyeFigureRows(JSON.parse(readFileSync('docs/content/experiments/stereo-fisheye/results/sessions.json', 'utf8')).cases)));
  writeFileSync('src/assets/guides/refocus-rms-vs-model-error.svg', refocusFigureSvg(refocusRows(JSON.parse(readFileSync('docs/content/experiments/refocus/results/sessions.json', 'utf8')).results, JSON.parse(readFileSync('docs/content/experiments/refocus/results/shifted.json', 'utf8')).results)));
  writeFileSync('src/assets/guides/temperature-rms-vs-model-error.svg', temperatureFigureSvg(temperatureRows(JSON.parse(readFileSync('docs/content/experiments/temperature/results/drift.json', 'utf8')).results)));
  writeFileSync('src/assets/guides/working-distance-rms-vs-model-error.svg', workingDistanceFigureSvg(workingDistanceRows(JSON.parse(readFileSync('docs/content/experiments/calibration-distance/results/sessions.json', 'utf8')).cases)));
  writeFileSync('src/assets/guides/circle-grid-half-turn-numbering.svg', halfTurnFigureSvg(halfTurnFigureRows(JSON.parse(readFileSync('docs/content/experiments/circle-grid-half-turn/results/mono.json', 'utf8')).grids)));
  { const band = JSON.parse(readFileSync('docs/content/experiments/defocus/results/pool_summary.json', 'utf8')).bands['mid-700-1250']; writeFileSync('src/assets/guides/defocus-views-read-by-reader.svg', defocusFigureSvg(defocusRows(band.discs), band.square_px_median)); }
  { const band = JSON.parse(readFileSync('docs/content/experiments/charuco-refine/results/pool_summary.json', 'utf8')).bands['mid-700-1250']; writeFileSync('src/assets/guides/charuco-refine-corner-error.svg', refineFigureSvg(refineRows(band.discs['0']), band.square_px_median)); }
  writeFileSync('src/assets/guides/subpix-window-corner-error.svg', windowFigureSvg(windowRows(JSON.parse(readFileSync('docs/content/experiments/subpix-window/results/pool_summary.json', 'utf8')).bands)));
  console.log('wrote src/assets/guides/*.svg');
}
