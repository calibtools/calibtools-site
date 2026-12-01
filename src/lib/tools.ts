/**
 * Single source of truth for tool metadata.
 * Imported by tools/index.astro, index.astro, and ToolTabs.astro.
 * A tool is `live: true` only when its page renders an interactive island.
 */
export interface ToolDef {
  key: string;
  href: string;
  title: string;
  body: string;
  cta: string;
  live: boolean;
  /** /tools/ only: the step of a calibration job this tool is for, what you put in and what you get. */
  step: string;
  input: string;
  output: string;
}

export const tools: ToolDef[] = [
  { key: 'generator', href: '/tools/generator/', title: 'Pattern generator', body: 'Checkerboard, ChArUco, AprilGrid, circles, ArUco and AprilTag markers. Print-exact PDF plus OpenCV, Kalibr and ROS config files.', cta: 'Generate', live: true, step: 'Make the pattern', input: 'Rows, columns, square and marker size, paper or board size', output: 'A PDF at 1:1 with a 100 mm scale bar, and the board description for OpenCV, Kalibr or ROS' },
  { key: 'fov', href: '/tools/fov/', title: 'FOV & resolution calculator', body: 'Sensor, lens and working distance in — field of view, mm per pixel and target size out.', cta: 'Calculate', live: true, step: 'Plan the setup', input: 'Sensor size, focal length, working distance', output: 'Field of view, millimeters per pixel and a target size that fits the view' },
  { key: 'wizard', href: '/tools/wizard/', title: 'Target selection wizard', body: 'Five questions, one recommendation: pattern, size, material.', cta: 'Start', live: true, step: 'Choose a board', input: 'Five answers: application, accuracy, camera, environment, software', output: 'One pattern, size and material' },
  { key: 'convert', href: '/tools/convert/', title: 'Format converter', body: 'Board descriptions between OpenCV JSON, Kalibr YAML and ROS 2 YAML, plus HALCON point tuples.', cta: 'Convert', live: true, step: 'Move a board description', input: 'A target config in OpenCV JSON, Kalibr YAML or ROS 2 YAML', output: 'The same board in the other two formats, or as HALCON point tuples' },
  { key: 'check', href: '/tools/check/', title: 'Detection check', body: 'See which markers OpenCV reads in a photo of your ChArUco, ArUco or AprilGrid board.', cta: 'Check', live: true, step: 'Check a photo', input: 'A photo of a ChArUco, ArUco or AprilGrid board and its settings', output: 'Which markers and corners OpenCV reads, drawn on the photo' },
  { key: 'quality', href: '/tools/quality/', title: 'Calibration quality analyzer', body: 'Coverage heatmap, reprojection error, parameter correlation — in your browser.', cta: 'Analyze', live: true, step: 'Judge a result', input: 'Calibration results as OpenCV-style JSON', output: 'Error of each view, parameter correlation, coverage and a list of findings' },
  { key: 'capture', href: '/tools/capture/', title: 'Capture assistant', body: 'Guided calibration image capture with 15 poses for optimal coverage.', cta: 'Capture', live: true, step: 'Take the images', input: 'A webcam, or a camera that shows up as one', output: '15 guided poses saved as PNG files' },
];
