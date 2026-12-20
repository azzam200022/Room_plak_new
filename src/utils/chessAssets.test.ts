import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_CHESS_ASSET_PATHS,
  CHESS_BOARD_ASSETS,
  CHESS_PIECE_ASSETS,
  CHESS_UI_ASSETS,
  getChessPieceAsset,
} from './chessAssets.ts';

test('all royal purple & gold chess assets exist on disk with non-zero size', () => {
  assert.ok(ALL_CHESS_ASSET_PATHS.length >= 29);
  for (const relUrl of ALL_CHESS_ASSET_PATHS) {
    const diskPath = path.join(process.cwd(), 'public', relUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing chess asset on disk: ${diskPath}`);
    const stat = fs.statSync(diskPath);
    assert.ok(stat.size > 1000, `Chess asset appears empty or corrupted: ${diskPath} (${stat.size}B)`);
  }
});

test('chess piece lookup returns ivory and black gold piece sets cleanly', () => {
  assert.equal(getChessPieceAsset('wK'), CHESS_PIECE_ASSETS.wK);
  assert.equal(getChessPieceAsset('bN'), CHESS_PIECE_ASSETS.bN);
  assert.equal(getChessPieceAsset(null), null);
  assert.equal(getChessPieceAsset('invalid'), null);
  assert.ok(CHESS_UI_ASSETS.bgVelvetFiligree.endsWith('.webp'));
  assert.ok(CHESS_BOARD_ASSETS.boardWalnutGold.endsWith('.webp'));
});
