import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGiftShowcaseFrame,
  detectGiftMediaOrientation,
  getGiftEdgeFeatherMaskStyle,
  getGiftShowcaseMaskStyle,
  getGiftStageBottomFadeMaskStyle,
  sanitizeDisplayMediaUrl,
} from './giftMediaLayout';

test('detectGiftMediaOrientation distinguishes portrait, landscape, and square media', () => {
  assert.equal(detectGiftMediaOrientation(1080, 1920), 'portrait');
  assert.equal(detectGiftMediaOrientation(900, 1200), 'portrait');
  assert.equal(detectGiftMediaOrientation(1280, 720), 'landscape');
  assert.equal(detectGiftMediaOrientation(1920, 820), 'landscape');
  assert.equal(detectGiftMediaOrientation(1000, 1000), 'square');
  assert.equal(detectGiftMediaOrientation(0, 0), 'landscape');
});

test('portrait media spans full screen height cleanly while preserving natural proportions', () => {
  // 9:20 ultra-tall portrait fills 100% height on 430x860
  const tall = computeGiftShowcaseFrame({
    mediaWidth: 1080,
    mediaHeight: 2400,
    viewportWidth: 430,
    viewportHeight: 860,
  });
  assert.equal(tall.orientation, 'portrait');
  assert.equal(tall.height, 860);
  assert.equal(tall.width, 387);
  assert.equal(tall.isFullHeight, true);

  // 9:16 portrait scales across the tall viewport without cropping or squaring
  const nineSixteen = computeGiftShowcaseFrame({
    mediaWidth: 1080,
    mediaHeight: 1920,
    viewportWidth: 430,
    viewportHeight: 860,
  });
  assert.equal(nineSixteen.orientation, 'portrait');
  assert.equal(nineSixteen.width, 430);
  assert.equal(nineSixteen.height, 764);
  assert.equal(nineSixteen.isFullHeight, true);
  assert.ok(nineSixteen.height > nineSixteen.width);
});

test('landscape media renders full width horizontally only without vertical stretch or square boxing', () => {
  const frame = computeGiftShowcaseFrame({
    mediaWidth: 1280,
    mediaHeight: 720,
    viewportWidth: 430,
    viewportHeight: 860,
  });
  assert.equal(frame.orientation, 'landscape');
  assert.equal(frame.width, 430);
  assert.equal(frame.height, 242);
  assert.equal(frame.isFullWidth, true);
  assert.equal(frame.isFullHeight, false);
  assert.ok(frame.width > frame.height);
});

test('invalid media dimensions fall back safely without NaN', () => {
  const frame = computeGiftShowcaseFrame({
    mediaWidth: NaN,
    mediaHeight: -10,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(frame.orientation, 'landscape');
  assert.equal(frame.width, 390);
  assert.ok(frame.height > 0 && Number.isFinite(frame.height));
});

test('all gift orientations apply translucent top/bottom veil masks and subtle horizontal edge feathering', () => {
  const portraitMask = getGiftShowcaseMaskStyle('portrait');
  assert.match(portraitMask.maskImage, /^linear-gradient\(to bottom,\s*rgba\(0,0,0,0\.24\) 0%/);
  assert.match(portraitMask.maskImage, /black 40%, black 74%.*rgba\(0,0,0,0\.26\) 100%\)$/);
  assert.equal(portraitMask.maskImage, portraitMask.WebkitMaskImage);

  const landscapeMask = getGiftShowcaseMaskStyle('landscape');
  assert.match(landscapeMask.maskImage, /black 10%, black 84%.*rgba\(0,0,0,0\.38\) 100%\)$/);
  assert.equal(landscapeMask.maskImage, landscapeMask.WebkitMaskImage);

  const squareMask = getGiftShowcaseMaskStyle('square');
  assert.match(squareMask.maskImage, /black 10%, black 82%.*rgba\(0,0,0,0\.36\) 100%\)$/);
  assert.equal(squareMask.maskImage, squareMask.WebkitMaskImage);

  const edgeMask = getGiftEdgeFeatherMaskStyle();
  assert.match(edgeMask.maskImage, /^linear-gradient\(to right,\s*transparent 0%.*black 3\.5%, black 96\.5%.*transparent 100%\)$/);
  assert.equal(edgeMask.maskImage, edgeMask.WebkitMaskImage);

  const bottomFadeMask = getGiftStageBottomFadeMaskStyle();
  assert.match(bottomFadeMask.maskImage, /^linear-gradient\(to bottom,\s*black 0%, black 72%.*rgba\(0,0,0,0\.16\) 100%\)$/);
  assert.equal(bottomFadeMask.maskImage, bottomFadeMask.WebkitMaskImage);
});

test('sanitizeDisplayMediaUrl allows safe local/https paths and rejects unsafe schemes', () => {
  assert.equal(sanitizeDisplayMediaUrl('/uploads/rooms/room_123_abc.png'), '/uploads/rooms/room_123_abc.png');
  assert.equal(sanitizeDisplayMediaUrl('/uploads/chat/chat_123_abc.webp'), '/uploads/chat/chat_123_abc.webp');
  assert.equal(sanitizeDisplayMediaUrl('https://cdn.example.com/cover.jpg'), 'https://cdn.example.com/cover.jpg');
  assert.equal(sanitizeDisplayMediaUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeDisplayMediaUrl('data:image/svg+xml,<svg/>'), null);
  assert.equal(sanitizeDisplayMediaUrl('/uploads/rooms/../secret.png'), null);
});


