/**
 * Single source of truth for header and footer navigation.
 * Imported by Nav.astro and Footer.astro.
 */

import { tools } from './tools';
import { software } from './software';

/** Name of the guides section (URL stays /calibacademy/). Owner decision 2026-11-22. */
export const ACADEMY_NAME = 'Calib Academy';

// ── Types ────────────────────────────────────────────────────────────

export interface NavItem {
  label: string;
  href: string;
  live?: boolean;
  description?: string;
}

export interface MegaMenuColumn {
  heading: string;
  items: NavItem[];
}

export interface NavGroup {
  key: string;
  label: string;
  /** Direct link (no dropdown). */
  href?: string;
  /** Dropdown items (flat list). */
  items?: NavItem[];
  /** Mega-menu columns. */
  columns?: MegaMenuColumn[];
  /** One link below the mega-menu columns (overview page). */
  footer?: NavItem;
  /** Other page sections that light up this group (Calib Academy pages light up Support). */
  sections?: string[];
}

/** Groups whose first dropdown item is promoted (weight 600, rule below it). */
export const PROMOTED_FIRST = new Set(['support']);

export interface FooterGroup {
  heading: string;
  items: NavItem[];
}

// ── Targets mega-menu ────────────────────────────────────────────────

export const targetsMega: MegaMenuColumn[] = [
  {
    heading: 'By pattern',
    items: [
      { label: 'Checkerboard targets', href: '/targets/checkerboard-aluminum/' },
      { label: 'ChArUco boards', href: '/targets/charuco-aluminum/' },
      { label: 'AprilGrid boards', href: '/targets/aprilgrid-aluminum/' },
      { label: 'Circle grid targets', href: '/targets/circlegrid-aluminum/' },
      { label: 'HALCON calibration plates', href: '/targets/halcon-aluminum/' },
    ],
  },
  {
    heading: 'By material',
    items: [
      { label: 'Aluminum targets', href: '/targets/collection/aluminum-boards/' },
      { label: 'Ceramic & glass targets', href: '/targets/collection/ceramic-glass/' },
      { label: 'ChArUco ceramic', href: '/targets/charuco-ceramic/' },
      { label: 'LiDAR & image quality', href: '/targets/collection/lidar-image-quality/' },
      { label: 'Multi-sensor & specialty', href: '/targets/collection/multi-sensor/' },
    ],
  },
  {
    heading: 'By application',
    items: [
      { label: 'ADAS & autonomous driving', href: '/applications/adas-sensor-calibration/' },
      { label: 'Robotics & hand-eye', href: '/applications/robotics-calibration/' },
      { label: 'Drones, VIO & SLAM', href: '/applications/drone-vio-slam-calibration/' },
      { label: 'Machine vision inspection', href: '/applications/machine-vision-calibration/' },
      { label: '3D vision', href: '/applications/3d-vision-calibration/' },
      { label: 'All applications', href: '/applications/' },
    ],
  },
  {
    heading: 'Accessories',
    items: [
      { label: 'Target mounting fixture', href: '/targets/mounting-fixture/' },
      { label: 'Mounts & Accessories', href: '/targets/collection/mounts-accessories/' },
      { label: 'All targets', href: '/targets/' },
    ],
  },
];

// ── Design & verify mega-menu (the seven browser apps under /tools/) ──
// Menu name changed from "Tools" on 2026-12-24 (owner decision). URLs and page titles are unchanged.

const toolItem = (key: string): NavItem => {
  const t = tools.find((x) => x.key === key)!;
  return { label: t.title, href: t.href };
};

export const designVerifyMega: MegaMenuColumn[] = [
  { heading: 'Design', items: ['generator', 'fov', 'wizard', 'convert'].map(toolItem) },
  { heading: 'Verify', items: ['check', 'quality', 'capture'].map(toolItem) },
];

// ── Support dropdown (Calib Academy first, separated like the generator in Tools) ──

export const supportDropdown: NavItem[] = [
  { label: ACADEMY_NAME, href: '/calibacademy/' },
  { label: 'FAQ', href: '/faq/' },
  { label: 'Shipping, duties & taxes', href: '/shipping/' },
  { label: 'Returns', href: '/returns/' },
  { label: 'Files & downloads', href: '/files/' },
  { label: 'About', href: '/about/' },
  { label: 'Contact', href: '/contact/' },
];

// ── Header groups (left to right) ────────────────────────────────────

export const headerGroups: NavGroup[] = [
  // Applications left the header on 2026-12-24 (owner decision); its pages light up Targets.
  { key: 'targets', label: 'Targets', columns: targetsMega, sections: ['applications'] },
  { key: 'tools', label: 'Design & verify', columns: designVerifyMega, footer: { label: 'All online apps', href: '/tools/' } },
  { key: 'plumbline', label: software.name, href: software.href },
  { key: 'support', label: 'Support', items: supportDropdown, sections: ['guides'] },
];

// ── Footer groups ────────────────────────────────────────────────────

export const footerGroups: FooterGroup[] = [
  {
    heading: 'Targets',
    items: [
      { label: 'All targets', href: '/targets/' },
      { label: 'Targets by application', href: '/applications/' },
      { label: 'Aluminum Targets', href: '/targets/collection/aluminum-boards/' },
      { label: 'Ceramic & Glass Targets', href: '/targets/collection/ceramic-glass/' },
      { label: 'LiDAR & Image Quality Targets', href: '/targets/collection/lidar-image-quality/' },
      { label: 'Multi-Sensor & Specialty Targets', href: '/targets/collection/multi-sensor/' },
      { label: 'Mounts & Accessories', href: '/targets/collection/mounts-accessories/' },
    ],
  },
  {
    heading: 'Design & verify',
    items: [
      { label: 'Pattern generator', href: '/tools/generator/' },
      { label: 'FOV calculator', href: '/tools/fov/' },
      { label: 'Target wizard', href: '/tools/wizard/' },
      { label: 'Format converter', href: '/tools/convert/' },
      { label: 'Detection check', href: '/tools/check/' },
      { label: 'Quality analyzer', href: '/tools/quality/' },
      { label: 'Capture assistant', href: '/tools/capture/' },
      { label: software.name, href: software.href },
    ],
  },
  {
    heading: 'Generators',
    items: [
      { label: 'Checkerboard generator', href: '/tools/generator/checkerboard/' },
      { label: 'ChArUco generator', href: '/tools/generator/charuco/' },
      { label: 'AprilGrid generator', href: '/tools/generator/aprilgrid/' },
      { label: 'Circle grid generator', href: '/tools/generator/circles/' },
      { label: 'ArUco marker generator', href: '/tools/generator/aruco/' },
      { label: 'AprilTag generator', href: '/tools/generator/apriltag/' },
    ],
  },
  {
    heading: 'Support',
    items: [
      { label: ACADEMY_NAME, href: '/calibacademy/' },
      { label: 'FAQ', href: '/faq/' },
      { label: 'Shipping, duties & taxes', href: '/shipping/' },
      { label: 'Returns', href: '/returns/' },
      { label: 'Files & downloads', href: '/files/' },
      { label: 'Contact', href: '/contact/' },
      { label: 'Your account', href: '/account/' },
    ],
  },
  {
    heading: 'Company',
    items: [
      { label: 'About', href: '/about/' },
      { label: 'Legal notice', href: '/imprint/' },
      { label: 'Terms of sale', href: '/terms/' },
      { label: 'Privacy', href: '/privacy/' },
    ],
  },
];
