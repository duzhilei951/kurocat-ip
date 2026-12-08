#!/usr/bin/env python3
"""KuroCat Avatar Maker — Zero-Compile External 2D Sprite Pack Builder.

Converts 1-5 armless character images (or a 2x2 / 3x2 / 1x4 grid sheet) into a
normalized KuroCat external sprite pack (`448x556` RGBA WebPs + `manifest.json`),
with exterior flood-fill background removal, halo decontamination, automatic
anchor/color calibration, annotated preview sheet, and one-command MCP hot-reload.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import re
import shutil
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    DEPS_OK = True
    DEPS_ERR = ""
except ImportError as exc:
    np = None  # type: ignore[assignment]
    Image = None  # type: ignore[assignment]
    ImageDraw = None  # type: ignore[assignment]
    ImageFont = None  # type: ignore[assignment]
    DEPS_OK = False
    DEPS_ERR = str(exc)

TARGET_W = 448
TARGET_H = 556
RESERVED_IDS = {"black", "ragdoll", "dafeiyu", "xiaoxiyue", "xiaonuangyang"}
EXPR_KEYS = ("idle", "blink", "shy", "happy", "cross")
RELEASE_PAGE_URL = "https://github.com/duzhilei951/kurocat-ip/releases/latest"
WINDOWS_EXE_URL = "https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe"


def sanitize_id(raw: str) -> str:
    cleaned = re.sub(r"[^a-z0-9_-]+", "-", raw.strip().lower()).strip("-")
    if not cleaned:
        return "my-avatar"
    return cleaned[:36]


def resolve_kurocat_sprites_dir(custom_dir: Optional[str] = None) -> Path:
    if custom_dir:
        return Path(custom_dir).expanduser().resolve()
    sys_name = platform.system()
    if sys_name == "Windows":
        appdata = os.environ.get("APPDATA")
        base = Path(appdata) if appdata else (Path.home() / "AppData" / "Roaming")
        return base / "kuro-cat-pet" / "sprites"
    if sys_name == "Darwin":
        return Path.home() / "Library" / "Application Support" / "kuro-cat-pet" / "sprites"
    xdg = os.environ.get("XDG_CONFIG_HOME")
    base = Path(xdg) if xdg else (Path.home() / ".config")
    return base / "kuro-cat-pet" / "sprites"


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def rgb_to_hex(rgb: Tuple[int, int, int]) -> str:
    return "#{:02x}{:02x}{:02x}".format(
        int(clamp(rgb[0], 0, 255)),
        int(clamp(rgb[1], 0, 255)),
        int(clamp(rgb[2], 0, 255)),
    )


def mix_rgb(rgb: Tuple[int, int, int], target: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    return (
        int(round(rgb[0] * (1 - t) + target[0] * t)),
        int(round(rgb[1] * (1 - t) + target[1] * t)),
        int(round(rgb[2] * (1 - t) + target[2] * t)),
    )


def detect_corner_background(arr: np.ndarray) -> Tuple[str, np.ndarray]:
    """Inspect corners and determine whether alpha is already transparent or white/green/uniform."""
    h, w = arr.shape[:2]
    pad = max(4, min(16, min(h, w) // 20))
    corners = np.concatenate(
        [
            arr[:pad, :pad].reshape(-1, 4),
            arr[:pad, -pad:].reshape(-1, 4),
            arr[-pad:, :pad].reshape(-1, 4),
            arr[-pad:, -pad:].reshape(-1, 4),
        ],
        axis=0,
    )
    if np.mean(corners[:, 3] < 24) > 0.65:
        return "transparent", np.array([255, 255, 255], dtype=np.float32)

    opaque_corners = corners[corners[:, 3] >= 24]
    if len(opaque_corners) == 0:
        return "transparent", np.array([255, 255, 255], dtype=np.float32)

    med_rgb = np.median(opaque_corners[:, :3], axis=0).astype(np.float32)
    r, g, b = float(med_rgb[0]), float(med_rgb[1]), float(med_rgb[2])
    if g - max(r, b) >= 24.0 and g >= 95.0:
        return "green", med_rgb
    # Low-level near-white threshold only handles JPEG compression drift; Stage 1 compliance still requires pure #FFFFFF.
    if min(r, g, b) >= 210.0 and (max(r, g, b) - min(r, g, b)) <= 34.0:
        return "white", med_rgb
    return "uniform", med_rgb


def remove_exterior_background(img: Image.Image, bg_mode: str = "auto", tolerance: float = 38.0) -> Image.Image:
    """Remove exterior backdrop via edge-connected flood fill without punching holes in white eyes/clothes."""
    rgba = img.convert("RGBA")
    max_side = max(rgba.size)
    if max_side > 1152:
        scale = 1152.0 / max_side
        rgba = rgba.resize(
            (max(1, int(round(rgba.width * scale))), max(1, int(round(rgba.height * scale)))),
            Image.Resampling.LANCZOS,
        )

    if bg_mode == "none":
        return rgba

    arr = np.array(rgba, dtype=np.uint8)
    h, w = arr.shape[:2]
    detected_mode, bg_rgb = detect_corner_background(arr)
    mode = detected_mode if bg_mode == "auto" else bg_mode
    if mode == "transparent":
        return rgba

    rgb = arr[:, :, :3].astype(np.float32)
    alpha = arr[:, :, 3].astype(np.float32)

    if mode == "white":
        bg_rgb = np.array([255.0, 255.0, 255.0], dtype=np.float32)
        min_ch = np.min(rgb, axis=2)
        max_ch = np.max(rgb, axis=2)
        chroma = max_ch - min_ch
        dist = np.linalg.norm(rgb - bg_rgb, axis=2)
        bg_cand = (alpha < 18) | ((min_ch >= 215.0) & (chroma <= 32.0)) | (dist <= tolerance * 0.85)
    elif mode == "green":
        g_excess = rgb[:, :, 1] - np.maximum(rgb[:, :, 0], rgb[:, :, 2])
        dist = np.linalg.norm(rgb - bg_rgb, axis=2)
        bg_cand = (alpha < 18) | ((g_excess >= 24.0) & (rgb[:, :, 1] >= 85.0)) | (dist <= tolerance)
    else:
        dist = np.linalg.norm(rgb - bg_rgb, axis=2)
        bg_cand = (alpha < 18) | (dist <= tolerance)

    # Pad 1px zero border and RGB flood-fill in C from (0, 0) (Pillow floodfill requires RGB tuple)
    padded = np.full((h + 2, w + 2), 255, dtype=np.uint8)
    padded[0, :] = 0
    padded[-1, :] = 0
    padded[:, 0] = 0
    padded[:, -1] = 0
    padded[1:-1, 1:-1] = np.where(bg_cand, 0, 255)

    mask_rgb = Image.fromarray(np.stack([padded, padded, padded], axis=-1), mode="RGB")
    ImageDraw.floodfill(mask_rgb, (0, 0), (128, 0, 0), thresh=0)
    exterior = np.array(mask_rgb, dtype=np.uint8)[1:-1, 1:-1, 0] == 128

    # Soft 1-2px fringe cleanup on subject pixels directly bordering exterior background
    ext_u8 = exterior.astype(np.uint8)
    adj = np.zeros((h, w), dtype=bool)
    adj[1:, :] |= ext_u8[:-1, :] > 0
    adj[:-1, :] |= ext_u8[1:, :] > 0
    adj[:, 1:] |= ext_u8[:, :-1] > 0
    adj[:, :-1] |= ext_u8[:, 1:] > 0
    fringe = adj & (~exterior)

    adj2 = np.zeros((h, w), dtype=bool)
    fringe_u8 = fringe.astype(np.uint8)
    adj2[1:, :] |= fringe_u8[:-1, :] > 0
    adj2[:-1, :] |= fringe_u8[1:, :] > 0
    adj2[:, 1:] |= fringe_u8[:, :-1] > 0
    adj2[:, :-1] |= fringe_u8[:, 1:] > 0
    fringe2 = (adj2 & (~exterior) & (~fringe))

    out = arr.astype(np.float32)
    out[exterior, 3] = 0.0

    # Decontaminate white/green color spill along outer 1px edge
    dist_full = np.linalg.norm(rgb - bg_rgb, axis=2)
    soft_zone = fringe & (dist_full < tolerance * 1.45)
    if np.any(soft_zone):
        new_a = np.clip((dist_full[soft_zone] - tolerance * 0.35) / (tolerance * 1.1), 0.12, 1.0)
        safe_a = np.maximum(new_a[:, None], 0.12)
        decontam = (rgb[soft_zone] - bg_rgb * (1.0 - safe_a)) / safe_a
        out[soft_zone, :3] = np.clip(decontam, 0.0, 255.0)
        out[soft_zone, 3] = np.minimum(out[soft_zone, 3], new_a * 255.0)

    # Extra dark-wallpaper defringe on bright low-chroma AA pixels strictly within 1-2px of exterior
    if float(np.mean(bg_rgb)) > 200.0:
        luma = out[:, :, 0] * 0.299 + out[:, :, 1] * 0.587 + out[:, :, 2] * 0.114
        chroma = np.max(out[:, :, :3], axis=2) - np.min(out[:, :, :3], axis=2)
        aa_halo = (luma > 105.0) & (chroma < 45.0) & (dist_full < tolerance * 3.2)
        ring1 = fringe & aa_halo
        ring2 = fringe2 & aa_halo
        if np.any(ring1):
            out[ring1, :3] = np.clip(out[ring1, :3] * 0.55, 0.0, 255.0)
            out[ring1, 3] = np.minimum(out[ring1, 3], out[ring1, 3] * 0.72)
        if np.any(ring2):
            out[ring2, :3] = np.clip(out[ring2, :3] * 0.78, 0.0, 255.0)
            out[ring2, 3] = np.minimum(out[ring2, 3], out[ring2, 3] * 0.88)

    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode="RGBA")


def find_tight_bbox(img: Image.Image, alpha_thresh: int = 14) -> Optional[Tuple[int, int, int, int]]:
    arr = np.array(img.convert("RGBA"), dtype=np.uint8)
    ys, xs = np.where(arr[:, :, 3] > alpha_thresh)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def normalize_to_canvas(
    cleaned_rgba: Image.Image,
    target_w: int = TARGET_W,
    target_h: int = TARGET_H,
    ref_scale: Optional[float] = None,
) -> Tuple[Image.Image, float]:
    """Crop tight and place top-anchored on TARGET_W x TARGET_H canvas so wide chibis never sink behind keyboard."""
    bbox = find_tight_bbox(cleaned_rgba)
    if bbox is None:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0)), 1.0

    crop = cleaned_rgba.crop(bbox)
    cw, ch = crop.size
    max_w = target_w - 40  # 408px horizontal safe fit
    max_h = target_h - 46  # 510px vertical safe fit (leaves ~34px top + 12px bottom)
    own_fit = min(max_w / max(1, cw), max_h / max(1, ch))

    if ref_scale is not None:
        # Preserve relative expression sizing while preventing clipping
        scale = min(own_fit, max(own_fit * 0.90, min(own_fit * 1.08, ref_scale)))
    else:
        scale = own_fit

    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    paste_x = (target_w - nw) // 2
    # Anchor near top (~34px margin) instead of sinking short/wide sprites to bottom,
    # keeping head & shoulders safely above the desktop keyboard plane.
    top_pad = 34
    if nh >= target_h - top_pad - 12:
        paste_y = max(4, target_h - 12 - nh)
    elif nh >= 320:
        paste_y = top_pad
    else:
        # Very short/wide bust: shift gently downward so bottom still reaches keyboard overlap
        paste_y = min(target_h - 12 - nh, top_pad + (320 - nh) // 3)
    canvas.paste(resized, (paste_x, paste_y), resized)
    return canvas, scale


def split_grid_sheet(sheet_path: Path, grid_spec: str, order: List[str]) -> Dict[str, Image.Image]:
    """Split a uniform grid sprite sheet (e.g. 2x2, 3x2, 1x4, 4x1) into trimmed cells."""
    m = re.match(r"^\s*(\d+)\s*x\s*(\d+)\s*$", grid_spec.lower())
    if not m:
        raise ValueError(f"Invalid --grid '{grid_spec}'. Expected COLSxROWS like 2x2 or 3x2.")
    cols, rows = int(m.group(1)), int(m.group(2))
    if cols < 1 or rows < 1:
        raise ValueError("Grid columns and rows must be >= 1.")

    sheet = Image.open(sheet_path).convert("RGBA")
    sw, sh = sheet.size
    cell_w = sw / cols
    cell_h = sh / rows

    out: Dict[str, Image.Image] = {}
    idx = 0
    for r in range(rows):
        for c in range(cols):
            if idx >= len(order):
                break
            key = order[idx].strip().lower()
            idx += 1
            if key in ("", "skip", "none", "_"):
                continue
            if key not in EXPR_KEYS:
                raise ValueError(f"Unknown expression key '{key}' in --grid-order. Allowed: {EXPR_KEYS}")
            # Inset 2% only as low-level fallback against accidental hairline bleeding;
            # visible grid dividers still violate Stage 1 compliance and must be regenerated.
            pad_x = cell_w * 0.02
            pad_y = cell_h * 0.02
            x0 = int(round(c * cell_w + pad_x))
            y0 = int(round(r * cell_h + pad_y))
            x1 = int(round((c + 1) * cell_w - pad_x))
            y1 = int(round((r + 1) * cell_h - pad_y))
            out[key] = sheet.crop((x0, y0, max(x0 + 1, x1), max(y0 + 1, y1)))
    return out


def sample_median_color(
    arr: np.ndarray,
    x0_frac: float,
    x1_frac: float,
    y0_frac: float,
    y1_frac: float,
    bright_skin_only: bool = False,
) -> Optional[Tuple[int, int, int]]:
    h, w = arr.shape[:2]
    x0, x1 = int(w * x0_frac), int(w * x1_frac)
    y0, y1 = int(h * y0_frac), int(h * y1_frac)
    region = arr[y0:y1, x0:x1]
    opaque = region[region[:, :, 3] > 200][:, :3]
    if len(opaque) < 20:
        return None
    if bright_skin_only:
        luma = opaque[:, 0] * 0.299 + opaque[:, 1] * 0.587 + opaque[:, 2] * 0.114
        r_i16 = opaque[:, 0].astype(np.int16)
        b_i16 = opaque[:, 2].astype(np.int16)
        warm = (opaque[:, 0] > opaque[:, 1]) & ((r_i16 - b_i16) >= 8) & (luma >= 150) & (luma <= 248)
        candidates = opaque[warm]
        if len(candidates) >= 12:
            opaque = candidates
    else:
        # Exclude near-black outline pixels when sampling garment color
        luma = opaque[:, 0] * 0.299 + opaque[:, 1] * 0.587 + opaque[:, 2] * 0.114
        non_outline = opaque[luma > 55]
        if len(non_outline) >= 16:
            opaque = non_outline
    med = np.median(opaque, axis=0)
    return int(med[0]), int(med[1]), int(med[2])


def sample_outline_color(arr: np.ndarray) -> Optional[Tuple[int, int, int]]:
    """Sample dominant dark lineart/outline RGB inside the subject so hand outlines match sprite ink."""
    h, w = arr.shape[:2]
    region = arr[int(h * 0.15) : int(h * 0.88), int(w * 0.18) : int(w * 0.82)]
    opaque = region[region[:, :, 3] > 200][:, :3]
    if len(opaque) < 40:
        return None
    luma = opaque[:, 0] * 0.299 + opaque[:, 1] * 0.587 + opaque[:, 2] * 0.114
    dark = opaque[(luma >= 12.0) & (luma <= 95.0)]
    if len(dark) < 24:
        return None
    med = np.median(dark, axis=0)
    return int(med[0]), int(med[1]), int(med[2])


def detect_tall_headgear_offset(arr: np.ndarray, y_min: int, sub_h: int) -> float:
    """Detect narrow twin-peak / tall ears or long hats at top 20% so eye_y shifts down onto the face."""
    h, _ = arr.shape[:2]
    mid_spans: List[int] = []
    for f in (0.30, 0.36, 0.42):
        ry = int(clamp(y_min + sub_h * f, 0, h - 1))
        xs = np.where(arr[ry, :, 3] > 40)[0]
        if len(xs) > 4:
            mid_spans.append(int(xs.max() - xs.min()))
    top_spans: List[int] = []
    for f in (0.06, 0.12, 0.18):
        ry = int(clamp(y_min + sub_h * f, 0, h - 1))
        xs = np.where(arr[ry, :, 3] > 40)[0]
        if len(xs) > 2:
            top_spans.append(int(xs.max() - xs.min()))
    if not mid_spans or not top_spans:
        return 0.0
    head_max = max(mid_spans)
    top_avg = sum(top_spans) / len(top_spans)
    if head_max > 24 and top_avg <= head_max * 0.58:
        return 0.14
    return 0.0


def detect_auto_shoulder_fraction(arr: np.ndarray, y_min: int, sub_h: int) -> float:
    """Estimate shoulder vertical fraction inside subject bbox; detects neck pinch when hair doesn't hide it."""
    h, _ = arr.shape[:2]
    head_spans: List[int] = []
    for f in (0.24, 0.30, 0.36, 0.42, 0.48):
        ry = int(clamp(y_min + sub_h * f, 0, h - 1))
        xs = np.where(arr[ry, :, 3] > 40)[0]
        if len(xs) > 4:
            head_spans.append(int(xs.max() - xs.min()))
    if not head_spans:
        return 0.59

    head_max = max(head_spans)
    best_span = head_max
    best_f = 0.59
    for step in range(44, 85, 2):
        f = step / 100.0
        ry = int(clamp(y_min + sub_h * f, 0, h - 1))
        xs = np.where(arr[ry, :, 3] > 40)[0]
        if len(xs) <= 4:
            continue
        span = int(xs.max() - xs.min())
        if span < best_span:
            best_span = span
            best_f = f

    if head_max > 20 and best_span <= head_max * 0.68:
        # Place shoulders slightly below the narrowest neck/chin pinch
        return clamp(best_f + 0.075, 0.50, 0.85)
    return 0.59


def calibrate_manifest(
    idle_canvas: Image.Image,
    args: argparse.Namespace,
) -> dict:
    arr = np.array(idle_canvas, dtype=np.uint8)
    h, w = arr.shape[:2]
    ys, xs = np.where(arr[:, :, 3] > 40)

    if len(ys) > 0:
        y_min = int(ys.min())
        y_max = int(ys.max())
        top_norm_y = round(float(clamp(y_min / h, 0.04, 0.28)), 3)
        bottom_norm_y = float(clamp((y_max + 1) / h, 0.40, 1.0))
        sub_h = max(1, y_max - y_min)
        sh_frac = args.sh_y if args.sh_y is not None else detect_auto_shoulder_fraction(arr, y_min, sub_h)
        sh_y_px = int(y_min + sub_h * sh_frac)
        sh_band = arr[max(0, sh_y_px - 8) : min(h, sh_y_px + 8), :, 3] > 40
        sh_xs = np.where(sh_band)[1]
        if len(sh_xs) > 10:
            left_x = float(np.percentile(sh_xs, 14)) / w
            right_x = float(np.percentile(sh_xs, 86)) / w
            sh_dx = clamp((right_x - left_x) * 0.5, 0.10, 0.19)
            cx = clamp((left_x + right_x) * 0.5, 0.44, 0.56)
        else:
            cx, sh_dx = 0.50, args.sh_dx
        sh_y = clamp(sh_y_px / h, 0.44, 0.85)
        tall_offset = detect_tall_headgear_offset(arr, y_min, sub_h)
    else:
        top_norm_y = 0.08
        bottom_norm_y = 0.96
        sub_h = int(h * 0.88)
        cx, sh_dx = 0.50, args.sh_dx
        sh_y = args.sh_y if args.sh_y is not None else 0.59
        tall_offset = 0.0

    if args.sh_dx_override is not None:
        sh_dx = args.sh_dx_override

    sh_l = [round(cx - sh_dx, 3), round(sh_y, 3)]
    sh_r = [round(cx + sh_dx, 3), round(sh_y, 3)]

    if args.eye_y is not None:
        eye_y = clamp(args.eye_y, 0.22, 0.58)
    else:
        # Auto eye line near 40% inside effective head/body height (compensates tall ears / long hats)
        eff_top = top_norm_y + (sub_h / h) * tall_offset
        eff_h = max(0.20, (sub_h / h) * (1.0 - tall_offset))
        eye_y = clamp(eff_top + eff_h * 0.40, 0.25, 0.58)
    eye_l = [round(cx - 0.09, 3), round(eye_y, 3)]
    eye_r = [round(cx + 0.09, 3), round(eye_y, 3)]
    cheeks = [
        [round(cx - 0.125, 3), round(min(0.75, eye_y + 0.062), 3)],
        [round(cx + 0.125, 3), round(min(0.75, eye_y + 0.062), 3)],
    ]

    draw_w = round(clamp(args.draw_w if args.draw_w is not None else 250.0, 180.0, 320.0), 1)
    draw_h = draw_w * (278.0 / 224.0)
    if args.base_char_y is not None:
        base_char_y = round(clamp(args.base_char_y, 320.0, 430.0), 1)
    else:
        # Keep shoulders >= 37px above MacBook keyboard top (y=309) & >= 44px above 65% top (y=316)
        # while keeping character bottom >= y=326 behind keyboard so it never floats with a gap.
        max_base_for_shoulders = 272.0 + (1.0 - sh_y) * draw_h
        min_base_for_bottom = 326.0 + (1.0 - bottom_norm_y) * draw_h
        if min_base_for_bottom <= max_base_for_shoulders:
            base_char_y = clamp(min(388.0, max_base_for_shoulders - 4.0), min_base_for_bottom, max_base_for_shoulders)
        else:
            base_char_y = min_base_for_bottom
        base_char_y = round(clamp(base_char_y, 320.0, 428.0), 1)

    sample_y0 = clamp(sh_y + 0.03, 0.48, 0.85)
    sample_y1 = clamp(max(sample_y0 + 0.14, bottom_norm_y - 0.04), sample_y0 + 0.06, 0.96)
    skin_y0 = clamp(eye_y - 0.06, 0.18, 0.48)
    skin_y1 = clamp(eye_y + 0.12, skin_y0 + 0.08, 0.68)
    sampled_sleeve = sample_median_color(arr, 0.34, 0.66, sample_y0, sample_y1, bright_skin_only=False) or (104, 143, 186)
    sampled_skin = sample_median_color(arr, 0.42, 0.58, skin_y0, skin_y1, bright_skin_only=True) or (251, 208, 180)
    sampled_outline = sample_outline_color(arr)

    sleeve_hex = args.sleeve_color or rgb_to_hex(sampled_sleeve)
    sleeve_cuff_hex = args.sleeve_cuff_color or rgb_to_hex(mix_rgb(sampled_sleeve, (255, 255, 255), 0.22))
    sleeve_outline_hex = rgb_to_hex(
        mix_rgb(sampled_outline, mix_rgb(sampled_sleeve, (18, 22, 34), 0.58), 0.35)
        if sampled_outline
        else mix_rgb(sampled_sleeve, (18, 22, 34), 0.58)
    )

    skin_hex = args.skin_color or rgb_to_hex(sampled_skin)
    skin_hi_hex = rgb_to_hex(mix_rgb(sampled_skin, (255, 255, 255), 0.48))
    skin_lo_hex = rgb_to_hex(mix_rgb(sampled_skin, (140, 82, 58), 0.28))
    skin_outline_hex = rgb_to_hex(
        mix_rgb(sampled_outline, mix_rgb(sampled_skin, (60, 34, 24), 0.56), 0.35)
        if sampled_outline
        else mix_rgb(sampled_skin, (60, 34, 24), 0.56)
    )

    accent_hex = args.accent_color or sleeve_hex
    accent_side_hex = args.accent_side_color or sleeve_outline_hex

    manifest = {
        "id": args.id,
        "name": args.name,
        "emoji": args.emoji,
        "armStyle": args.arm_style,
        "sleeveColor": sleeve_hex,
        "sleeveStripeColor": args.sleeve_stripe_color or "#eef4fb",
        "sleeveCuffColor": sleeve_cuff_hex,
        "sleeveOutlineColor": sleeve_outline_hex,
        "skinColor": skin_hex,
        "skinHighlightColor": skin_hi_hex,
        "skinShadowColor": skin_lo_hex,
        "skinOutlineColor": skin_outline_hex,
        "accentColor": accent_hex,
        "accentSideColor": accent_side_hex,
        "blushColor": "#ff6e94",
        "rippleColor": accent_hex,
        "particleHeart": args.particle_heart,
        "particleSparkle": args.particle_sparkle,
        "headTopNormY": top_norm_y,
        "shL": sh_l,
        "shR": sh_r,
        "eyeL": eye_l,
        "eyeR": eye_r,
        "cheeks": cheeks,
        "drawW": draw_w,
        "baseCharY": base_char_y,
        "liveEyesEnabled": False,
    }
    if args.arm_width_scale is not None:
        manifest["armWidthScale"] = round(clamp(args.arm_width_scale, 0.65, 1.45), 2)
    if args.outline_width is not None:
        manifest["outlineWidth"] = round(clamp(args.outline_width, 1.0, 3.5), 2)

    if args.eyes_json:
        eyes_data = json.loads(Path(args.eyes_json).read_text(encoding="utf-8"))
        if isinstance(eyes_data, dict):
            if "eyes" in eyes_data:
                manifest["eyes"] = eyes_data["eyes"]
            if "eyeIrisPalette" in eyes_data:
                manifest["eyeIrisPalette"] = eyes_data["eyeIrisPalette"]
            manifest["liveEyesEnabled"] = bool(manifest.get("eyes"))
        elif isinstance(eyes_data, list):
            manifest["eyes"] = eyes_data
            manifest["liveEyesEnabled"] = len(eyes_data) >= 2

    return manifest


def evaluate_quality_gates(
    idle_clean: Image.Image,
    idle_canvas: Image.Image,
    manifest: dict,
    frame_count: int,
    skin_overridden: bool,
    raw_idle: Optional[Image.Image] = None,
) -> Tuple[List[dict], bool]:
    """Run deterministic quality checks and return structured machine-readable diagnostics."""
    diags: List[dict] = []
    if raw_idle is not None:
        raw_arr = np.array(raw_idle.convert("RGBA"), dtype=np.uint8)
        raw_mode, raw_med = detect_corner_background(raw_arr)
        raw_min = float(np.min(raw_med))
        raw_chroma = float(np.max(raw_med) - np.min(raw_med))
        if raw_mode == "uniform" or (raw_mode == "white" and (raw_min < 242.0 or raw_chroma > 16.0)):
            diags.append({
                "code": "NON_PURE_WHITE_SOURCE_BG",
                "severity": "warn",
                "metric": [int(round(v)) for v in raw_med],
                "hint": "Source corners are off-white/beige/tinted rather than pure #FFFFFF; per Stage 1 compliance redline, non-white backdrops must not be passed off as compliant pure-white input.",
            })
    clean_alpha = np.array(idle_clean.convert("RGBA"), dtype=np.uint8)[:, :, 3]
    ch, cw = clean_alpha.shape
    pad = max(2, min(8, ch // 40, cw // 40))

    # 1. Border opacity check on matted image (catches unkeyed solid/gradient backgrounds)
    top_strip = clean_alpha[:pad, :] > 40
    left_strip = clean_alpha[:, :pad] > 40
    right_strip = clean_alpha[:, -pad:] > 40
    border_total = top_strip.size + left_strip.size + right_strip.size
    border_opaque = int(np.sum(top_strip) + np.sum(left_strip) + np.sum(right_strip))
    border_ratio = border_opaque / max(1, border_total)
    if border_ratio > 0.18:
        diags.append({
            "code": "BG_NOT_TRANSPARENT",
            "severity": "error",
            "metric": round(border_ratio, 3),
            "hint": "Outer perimeter of matted image still has opaque pixels; re-run with higher --tolerance (e.g. 54) or regenerate on pure #FFFFFF background.",
        })

    arr = np.array(idle_canvas.convert("RGBA"), dtype=np.uint8)
    h, w = arr.shape[:2]
    alpha = arr[:, :, 3]

    # 2. Subject bbox coverage check
    ys, xs = np.where(alpha > 40)
    if len(xs) == 0 or (xs.max() - xs.min()) < w * 0.28 or (ys.max() - ys.min()) < h * 0.34:
        diags.append({
            "code": "TINY_SUBJECT",
            "severity": "warn",
            "hint": "Character silhouette is very small inside 448x556 frame; crop tighter around waist-up portrait.",
        })

    # 3. Shoulder-to-keyboard clearance check
    draw_h = float(manifest.get("drawW", 250.0)) * (278.0 / 224.0)
    sh_y = float(manifest.get("shL", [0.36, 0.60])[1])
    base_y = float(manifest.get("baseCharY", 390.0))
    sh_world_y = base_y - (1.0 - sh_y) * draw_h
    if sh_world_y > 278.0 and manifest.get("armStyle") != "paw_only":
        diags.append({
            "code": "SHOULDER_CLIPPING_RISK",
            "severity": "warn",
            "metric": round(sh_world_y, 1),
            "hint": "Shoulder anchor sits close to keyboard top (y=307..316); lower --base-char-y or use --arm-style paw_only if needed.",
        })

    # 4. Skin color warmth check (catches cool-toned hair/hat sampled as skin)
    if not skin_overridden:
        skin_hex = str(manifest.get("skinColor", "")).lstrip("#")
        if len(skin_hex) == 6:
            try:
                sr, sg, sb = int(skin_hex[0:2], 16), int(skin_hex[2:4], 16), int(skin_hex[4:6], 16)
                if sr <= sg or (sr - sb) < 4:
                    diags.append({
                        "code": "SKIN_COLOR_SUSPECT",
                        "severity": "warn",
                        "metric": f"#{skin_hex}",
                        "hint": "Auto-sampled skinColor looks cool-toned; inspect preview_sheet.png or pass --skin-color #fbd0b4.",
                    })
            except ValueError:
                pass

    if frame_count <= 1:
        diags.append({
            "code": "SINGLE_FRAME_ONLY",
            "severity": "info",
            "hint": "Only idle frame packed; pass 2x2 --sheet or --blink/--shy/--happy for full expressions.",
        })

    quality_ok = not any(d["severity"] == "error" for d in diags)
    return diags, quality_ok


def draw_checkerboard(w: int, h: int, cell: int = 16) -> Image.Image:
    ys, xs = np.indices((h, w))
    even = ((xs // cell) + (ys // cell)) % 2 == 0
    rgb = np.where(even[:, :, None], 238, 214).astype(np.uint8)
    alpha = np.full((h, w, 1), 255, dtype=np.uint8)
    rgba = np.concatenate([np.repeat(rgb, 3, axis=2), alpha], axis=2)
    return Image.fromarray(rgba, mode="RGBA")


def build_preview_sheet(out_dir: Path, saved_frames: Dict[str, Image.Image], manifest: dict) -> Path:
    keys = [k for k in EXPR_KEYS if k in saved_frames]
    pad = 16
    label_h = 34
    cell_w = TARGET_W // 2  # 224x278 compact preview cards
    cell_h = TARGET_H // 2
    total_w = pad + len(keys) * (cell_w + pad)
    total_h = pad + label_h + cell_h + pad

    sheet = Image.new("RGBA", (total_w, total_h), (24, 27, 36, 255))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    sh_l = manifest["shL"]
    sh_r = manifest["shR"]
    eye_l = manifest["eyeL"]
    eye_r = manifest["eyeR"]
    cheeks = manifest["cheeks"]
    head_top = manifest["headTopNormY"]

    for i, key in enumerate(keys):
        x0 = pad + i * (cell_w + pad)
        y0 = pad + label_h
        bg = draw_checkerboard(cell_w, cell_h, cell=12)
        sprite_small = saved_frames[key].resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        bg.alpha_composite(sprite_small)
        sheet.paste(bg, (x0, y0))
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + cell_h - 1], outline=(90, 100, 120, 255), width=1)
        draw.text((x0 + 6, pad + 8), f"{key}.webp", fill=(240, 244, 255, 255), font=font)

        if key == "idle":
            ht_y = int(round(y0 + head_top * cell_h))
            draw.line([(x0, ht_y), (x0 + cell_w, ht_y)], fill=(250, 204, 21, 220), width=1)
            # Draw keyboard top occlusion boundary (MacBook top y=309 on 420x440 stage)
            draw_h_stage = float(manifest.get("drawW", 250.0)) * (278.0 / 224.0)
            base_char_y_stage = float(manifest.get("baseCharY", 390.0))
            kb_norm_y = clamp((309.0 - (base_char_y_stage - draw_h_stage)) / max(1.0, draw_h_stage), 0.05, 0.99)
            kb_y = int(round(y0 + kb_norm_y * cell_h))
            for dash_x in range(x0 + 4, x0 + cell_w - 4, 10):
                draw.line([(dash_x, kb_y), (min(x0 + cell_w - 4, dash_x + 5), kb_y)], fill=(249, 115, 22, 240), width=2)
            draw.text((x0 + 6, max(y0 + 4, kb_y - 14)), "KB TOP", fill=(249, 115, 22, 255), font=font)
            for pt in (sh_l, sh_r):
                px = int(round(x0 + pt[0] * cell_w))
                py = int(round(y0 + pt[1] * cell_h))
                draw.line([(px - 7, py), (px + 7, py)], fill=(239, 68, 68, 255), width=2)
                draw.line([(px, py - 7), (px, py + 7)], fill=(239, 68, 68, 255), width=2)
            for pt in (eye_l, eye_r):
                px = int(round(x0 + pt[0] * cell_w))
                py = int(round(y0 + pt[1] * cell_h))
                draw.line([(px - 6, py), (px + 6, py)], fill=(56, 189, 248, 255), width=2)
                draw.line([(px, py - 6), (px, py + 6)], fill=(56, 189, 248, 255), width=2)
            for pt in cheeks:
                px = int(round(x0 + pt[0] * cell_w))
                py = int(round(y0 + pt[1] * cell_h))
                draw.ellipse([px - 5, py - 3, px + 5, py + 3], outline=(244, 114, 182, 255), width=2)

    preview_path = out_dir / "preview_sheet.png"
    sheet.save(preview_path, "PNG")
    return preview_path


def mcp_reload_and_activate(pack_id: str, port: int = 27420) -> dict:
    url = f"http://127.0.0.1:{port}/mcp"
    payload = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {
                "name": "reload_sprite_packs",
                "arguments": {"activateId": pack_id},
            },
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))


def check_environment(sprites_dir_override: Optional[str], port: int) -> dict:
    sprites_dir = resolve_kurocat_sprites_dir(sprites_dir_override)
    app_dir = sprites_dir.parent
    data_dir_exists = app_dir.exists()
    settings_exists = (app_dir / "settings.json").is_file()
    existing_packs = []
    if sprites_dir.is_dir():
        existing_packs = sorted(
            d.name for d in sprites_dir.iterdir()
            if d.is_dir() and not d.name.startswith(".")
        )

    mcp_reachable = False
    health_payload = None
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1.5) as resp:
            health_payload = json.loads(resp.read().decode("utf-8"))
            mcp_reachable = bool(health_payload.get("ok"))
    except (urllib.error.URLError, OSError, TimeoutError, json.JSONDecodeError):
        pass

    return {
        "os": platform.system(),
        "python": platform.python_version(),
        "depsOk": DEPS_OK,
        "depsError": DEPS_ERR if not DEPS_OK else None,
        "installDepsCmd": f'"{sys.executable}" -m pip install pillow numpy' if not DEPS_OK else None,
        "kurocatDataDir": str(app_dir),
        "kurocatInstalledBefore": data_dir_exists or settings_exists or mcp_reachable,
        "spritesDir": str(sprites_dir),
        "existingSpritePacks": existing_packs,
        "mcpReachable": mcp_reachable,
        "health": health_payload,
        "downloadLinks": {
            "releasesPage": RELEASE_PAGE_URL,
            "windowsExeDirect": WINDOWS_EXE_URL,
        },
    }


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Build KuroCat zero-compile 2D sprite packs.")
    p.add_argument("--check-env", action="store_true", help="Inspect local KuroCat, spritesDir, MCP, and Python deps as JSON")
    p.add_argument("--id", help="Unique lowercase ID (e.g. my-avatar)")
    p.add_argument("--name", help="Display name in KuroCat menu (defaults to --id)")
    p.add_argument("--emoji", default="✨", help="Display emoji badge")
    p.add_argument("--out", help="Output directory (defaults to sprites/<id> when --install is set)")

    # Input mode 1: separate files
    p.add_argument("--idle", help="Path to idle image (required unless --sheet is used)")
    p.add_argument("--blink", help="Path to blink image")
    p.add_argument("--shy", help="Path to shy image")
    p.add_argument("--happy", help="Path to happy image")
    p.add_argument("--cross", help="Path to cross/annoyed image")

    # Input mode 2: grid sheet
    p.add_argument("--sheet", help="Path to multi-expression sprite sheet image")
    p.add_argument("--grid", default="2x2", help="Grid dimensions COLSxROWS (default: 2x2)")
    p.add_argument(
        "--grid-order",
        default="idle,blink,shy,happy",
        help="Comma-separated expression names matching grid cells left-to-right top-to-bottom",
    )

    # Matting & style options
    p.add_argument("--bg-mode", choices=["auto", "white", "green", "none"], default="auto")
    p.add_argument("--tolerance", type=float, default=38.0, help="Background color distance tolerance")
    p.add_argument(
        "--arm-style",
        choices=["short_sleeve", "paw_only", "striped_overall", "solid_sleeve", "sailor", "paw"],
        default="short_sleeve",
    )
    p.add_argument("--arm-width-scale", type=float, default=None, help="Optional hand/arm width scale (0.65..1.45)")
    p.add_argument("--outline-width", type=float, default=None, help="Optional hand/arm outline width (1.0..3.5)")
    p.add_argument("--sleeve-color", help="Override sleeve CSS color (e.g. #688fba)")
    p.add_argument("--sleeve-stripe-color", help="Override stripe/pad CSS color")
    p.add_argument("--sleeve-cuff-color", help="Override cuff CSS color")
    p.add_argument("--skin-color", help="Override hand/skin CSS color (e.g. #fbd0b4)")
    p.add_argument("--accent-color", help="Override keyboard accent CSS color")
    p.add_argument("--accent-side-color", help="Override accent side CSS color")
    p.add_argument("--particle-heart", default="🧡")
    p.add_argument("--particle-sparkle", default="✨")

    # Calibration options (None = auto-calibrate from silhouette & keyboard clearance)
    p.add_argument("--sh-y", type=float, default=None, help="Shoulder anchor vertical fraction inside subject bbox (auto if omitted)")
    p.add_argument("--sh-dx", type=float, default=0.14, help="Default half shoulder width fraction")
    p.add_argument("--sh-dx-override", type=float, default=None, help="Force exact half shoulder width fraction")
    p.add_argument("--eye-y", type=float, default=None, help="Eye cover anchor vertical canvas fraction (auto if omitted)")
    p.add_argument("--draw-w", type=float, default=None, help="Logical stage width (180..320, default 250)")
    p.add_argument("--base-char-y", type=float, default=None, help="Stage baseline Y (320..430, auto-calibrated if omitted)")
    p.add_argument("--eyes-json", help="Optional JSON file containing custom 224x278 Live2D eyes[] polygons")

    # Extras
    p.add_argument("--preview-sheet", action="store_true", help="Write preview_sheet.png with anchor crosshairs")
    p.add_argument("--strict", action="store_true", help="Exit non-zero (3) if quality gates emit any severity=error diagnostic")
    p.add_argument("--install", action="store_true", help="Copy finished pack to local KuroCat sprites/<id>/")
    p.add_argument("--sprites-dir", help="Override KuroCat sprites root directory when using --install")
    p.add_argument("--export-kcat", help="Optional output path to export a shareable .kcat package (e.g. out/my-avatar.kcat)")
    p.add_argument("--activate", action="store_true", help="Call local KuroCat MCP reload_sprite_packs + activate")
    p.add_argument("--mcp-port", type=int, default=27420, help="KuroCat MCP HTTP port (default: 27420)")
    return p.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = parse_args(argv)
    if args.check_env:
        print(json.dumps(check_environment(args.sprites_dir, args.mcp_port), ensure_ascii=False, indent=2))
        return 0

    if not DEPS_OK:
        sys.stderr.write(
            f"Missing dependency: run `\"{sys.executable}\" -m pip install pillow numpy` first.\n"
            f"Details: {DEPS_ERR}\n"
        )
        return 2

    if not args.id:
        sys.stderr.write("Error: --id is required unless --check-env is passed.\n")
        return 1
    args.id = sanitize_id(args.id)
    if not args.name:
        args.name = args.id
    if not args.out:
        if args.install or args.activate:
            args.out = str(resolve_kurocat_sprites_dir(args.sprites_dir) / args.id)
        else:
            sys.stderr.write("Error: --out is required unless --install or --check-env is passed.\n")
            return 1

    if args.id in RESERVED_IDS:
        sys.stderr.write(f"Error: ID '{args.id}' is reserved by built-in KuroCat characters {sorted(RESERVED_IDS)}.\n")
        return 1

    raw_images: Dict[str, Image.Image] = {}
    if args.sheet:
        order = [s.strip() for s in args.grid_order.split(",")]
        raw_images.update(split_grid_sheet(Path(args.sheet), args.grid, order))

    for key in EXPR_KEYS:
        val = getattr(args, key)
        if val:
            raw_images[key] = Image.open(Path(val)).convert("RGBA")

    if "idle" not in raw_images:
        sys.stderr.write("Error: Missing 'idle' image. Pass --idle <path> or include 'idle' in --sheet/--grid-order.\n")
        return 1

    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    # Process idle first to compute reference subject scale (with self-healing tolerance bump if needed)
    auto_repairs: List[str] = []
    effective_tol = args.tolerance
    idle_clean = remove_exterior_background(raw_images["idle"], args.bg_mode, effective_tol)
    idle_canvas, ref_scale = normalize_to_canvas(idle_clean)
    tmp_manifest = calibrate_manifest(idle_canvas, args)
    pre_diags, _ = evaluate_quality_gates(
        idle_clean, idle_canvas, tmp_manifest, len(raw_images), bool(args.skin_color)
    )
    if any(d["code"] == "BG_NOT_TRANSPARENT" for d in pre_diags) and effective_tol < 52.0 and args.bg_mode != "none":
        effective_tol = 54.0
        idle_clean = remove_exterior_background(raw_images["idle"], args.bg_mode, effective_tol)
        idle_canvas, ref_scale = normalize_to_canvas(idle_clean)
        auto_repairs.append("auto_bumped_tolerance_to_54")

    saved_frames: Dict[str, Image.Image] = {"idle": idle_canvas}
    idle_canvas.save(out_dir / "idle.webp", "WEBP", quality=92, method=6)

    for key in ("blink", "shy", "happy", "cross"):
        if key not in raw_images:
            continue
        cleaned = remove_exterior_background(raw_images[key], args.bg_mode, effective_tol)
        canvas, _ = normalize_to_canvas(cleaned, ref_scale=ref_scale)
        saved_frames[key] = canvas
        canvas.save(out_dir / f"{key}.webp", "WEBP", quality=92, method=6)

    manifest = calibrate_manifest(idle_canvas, args)
    diagnostics, quality_ok = evaluate_quality_gates(
        idle_clean, idle_canvas, manifest, len(saved_frames), bool(args.skin_color), raw_idle=raw_images["idle"]
    )
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    preview_path = None
    if args.preview_sheet:
        preview_path = build_preview_sheet(out_dir, saved_frames, manifest)

    installed_dir = None
    mcp_result = None
    if args.install or args.activate:
        sprites_root = resolve_kurocat_sprites_dir(args.sprites_dir)
        installed_dir = sprites_root / args.id
        installed_dir.mkdir(parents=True, exist_ok=True)
        if installed_dir.resolve() != out_dir.resolve():
            for fname in ["manifest.json"] + [f"{k}.webp" for k in saved_frames]:
                shutil.copy2(out_dir / fname, installed_dir / fname)

    if args.activate:
        try:
            mcp_result = mcp_reload_and_activate(args.id, port=args.mcp_port)
        except (urllib.error.URLError, OSError, TimeoutError) as exc:
            mcp_result = {
                "status": "installed_manual_switch",
                "hint": "形象包已成功安装到 sprites 目录。当前未检测到 MCP 连接（可能手动关闭了 MCP 或桌宠尚未运行）；无需重启或编译，直接在桌宠右键菜单里点选新形象即可生效。",
                "detail": str(exc),
            }

    kcat_path = None
    if args.export_kcat:
        kcat_path = Path(args.export_kcat).expanduser().resolve()
        if kcat_path.suffix.lower() != ".kcat":
            kcat_path = kcat_path.with_suffix(".kcat")
        kcat_path.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(kcat_path, "w", compression=zipfile.ZIP_STORED) as zf:
            for fname in ["manifest.json"] + [f"{k}.webp" for k in saved_frames]:
                zf.write(out_dir / fname, arcname=fname)

    summary = {
        "id": args.id,
        "name": args.name,
        "outDir": str(out_dir),
        "frames": list(saved_frames.keys()),
        "manifestPath": str(manifest_path),
        "previewSheetPath": str(preview_path) if preview_path else None,
        "installedDir": str(installed_dir) if installed_dir else None,
        "kcatPath": str(kcat_path) if kcat_path else None,
        "mcpResult": mcp_result,
        "qualityOk": quality_ok,
        "autoRepairs": auto_repairs,
        "diagnostics": diagnostics,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    if args.strict and not quality_ok:
        return 3
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
