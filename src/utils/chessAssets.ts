export const CHESS_UI_ASSETS = {
  bgVelvetFiligree: '/assets/chess/ui/bg_velvet_filigree.webp',
  bgVelvetTileRepeat: '/assets/chess/ui/bg_velvet_tile_repeat.webp',
  topBarFrame: '/assets/chess/ui/top_bar_frame.webp',
  playersBarFrame: '/assets/chess/ui/players_bar_frame.webp',
  bottomDockFrame: '/assets/chess/ui/bottom_dock_frame.webp',
  btnClose: '/assets/chess/ui/btn_close.png',
  btnSound: '/assets/chess/ui/btn_sound.png',
  btnMic: '/assets/chess/ui/btn_mic.png',
  btnHeadphone: '/assets/chess/ui/btn_headphone.png',
  btnMenu: '/assets/chess/ui/btn_menu.png',
  badgeTurnGreen: '/assets/chess/ui/badge_turn_green.png',
  pillTimerDark: '/assets/chess/ui/pill_timer_dark.png',
  pillTimerGold: '/assets/chess/ui/pill_timer_gold.png',
  btnForfeitRed: '/assets/chess/ui/btn_forfeit_red.png',
  ribbonPurple: '/assets/chess/ui/ribbon_purple.png',
  avatarCluster: '/assets/chess/ui/avatar_cluster.png',
} as const;

export const CHESS_BOARD_ASSETS = {
  boardWalnutGold: '/assets/chess/board/board_walnut_gold.webp',
  highlightTileGold: '/assets/chess/board/highlight_tile_gold.png',
} as const;

export const CHESS_PIECE_ASSETS = {
  wK: '/assets/chess/pieces/wK.png',
  wQ: '/assets/chess/pieces/wQ.png',
  wR: '/assets/chess/pieces/wR.png',
  wB: '/assets/chess/pieces/wB.png',
  wN: '/assets/chess/pieces/wN.png',
  wP: '/assets/chess/pieces/wP.png',
  bK: '/assets/chess/pieces/bK.png',
  bQ: '/assets/chess/pieces/bQ.png',
  bR: '/assets/chess/pieces/bR.png',
  bB: '/assets/chess/pieces/bB.png',
  bN: '/assets/chess/pieces/bN.png',
  bP: '/assets/chess/pieces/bP.png',
} as const;

export type ChessPieceAssetKey = keyof typeof CHESS_PIECE_ASSETS;

export function getChessPieceAsset(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code in CHESS_PIECE_ASSETS) {
    return CHESS_PIECE_ASSETS[code as ChessPieceAssetKey];
  }
  return null;
}

export const ALL_CHESS_ASSET_PATHS: string[] = [
  ...Object.values(CHESS_UI_ASSETS),
  ...Object.values(CHESS_BOARD_ASSETS),
  ...Object.values(CHESS_PIECE_ASSETS),
];
