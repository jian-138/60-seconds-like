from __future__ import annotations

from pathlib import Path
from typing import Iterable
from collections import deque

from PIL import Image, ImageFilter


ROOT = Path(r"E:\60s like")
SOURCE = ROOT / "public" / "art" / "characters" / "AllCharactor.png"
OUTPUT_DIR = ROOT / "public" / "art" / "characters" / "extracted"

BACKGROUND_THRESHOLD = 60
PADDING = 8

# These boxes are chosen to match the new horizontal lineup in AllCharactor.png.
RAW_SLICES = [
    ("char_laoma_large", (0, 0, 112, 322)),
    ("char_meili_large", (112, 0, 208, 322)),
    ("char_tiezhu", (220, 0, 334, 322)),
    ("char_xiaoyu", (334, 0, 416, 322)),
]

def color_distance(pixel: tuple[int, int, int], color: tuple[int, int, int]) -> int:
    return abs(pixel[0] - color[0]) + abs(pixel[1] - color[1]) + abs(pixel[2] - color[2])


def build_foreground_mask(crop: Image.Image) -> Image.Image:
    rgb = crop.convert("RGB")
    width, height = rgb.size
    px = rgb.load()
    edge_pixels: list[tuple[int, int, int]] = []

    for x in range(width):
        edge_pixels.append(px[x, 0])
        edge_pixels.append(px[x, height - 1])
    for y in range(height):
        edge_pixels.append(px[0, y])
        edge_pixels.append(px[width - 1, y])

    background_color = tuple(sum(pixel[channel] for pixel in edge_pixels) // len(edge_pixels) for channel in range(3))

    background = Image.new("L", (width, height), 0)
    bg_px = background.load()
    visited: set[tuple[int, int]] = set()
    queue = deque()

    def maybe_enqueue(x: int, y: int) -> None:
        if not (0 <= x < width and 0 <= y < height):
            return
        if (x, y) in visited:
            return
        if color_distance(px[x, y], background_color) > BACKGROUND_THRESHOLD:
            return
        visited.add((x, y))
        queue.append((x, y))

    for x in range(width):
        maybe_enqueue(x, 0)
        maybe_enqueue(x, height - 1)
    for y in range(height):
        maybe_enqueue(0, y)
        maybe_enqueue(width - 1, y)

    while queue:
        cx, cy = queue.popleft()
        bg_px[cx, cy] = 255
        for nx, ny in (
            (cx + 1, cy),
            (cx - 1, cy),
            (cx, cy + 1),
            (cx, cy - 1),
            (cx + 1, cy + 1),
            (cx + 1, cy - 1),
            (cx - 1, cy + 1),
            (cx - 1, cy - 1),
        ):
            maybe_enqueue(nx, ny)

    foreground = Image.new("L", (width, height), 0)
    fg_px = foreground.load()
    for y in range(height):
        for x in range(width):
            fg_px[x, y] = 0 if bg_px[x, y] else 255

    return (
        foreground
        .filter(ImageFilter.MaxFilter(3))
        .filter(ImageFilter.MinFilter(3))
        .filter(ImageFilter.MaxFilter(3))
    )


def trim_to_content(image: Image.Image) -> Image.Image:
    bbox = image.getchannel("A").getbbox()
    return image.crop(bbox) if bbox else image


def keep_largest_component(mask: Image.Image) -> Image.Image:
    src = mask.convert("L")
    width, height = src.size
    px = src.load()
    visited: set[tuple[int, int]] = set()
    best: list[tuple[int, int]] = []

    for y in range(height):
        for x in range(width):
            if px[x, y] == 0 or (x, y) in visited:
                continue

            queue = deque([(x, y)])
            visited.add((x, y))
            component: list[tuple[int, int]] = []

            while queue:
                cx, cy = queue.popleft()
                component.append((cx, cy))

                for nx, ny in (
                    (cx + 1, cy),
                    (cx - 1, cy),
                    (cx, cy + 1),
                    (cx, cy - 1),
                    (cx + 1, cy + 1),
                    (cx + 1, cy - 1),
                    (cx - 1, cy + 1),
                    (cx - 1, cy - 1),
                ):
                    if 0 <= nx < width and 0 <= ny < height and px[nx, ny] != 0 and (nx, ny) not in visited:
                        visited.add((nx, ny))
                        queue.append((nx, ny))

            if len(component) > len(best):
                best = component

    result = Image.new("L", src.size, 0)
    dst = result.load()
    for x, y in best:
        dst[x, y] = 255
    return result


def save_crops(source: Image.Image, slices: Iterable[tuple[str, tuple[int, int, int, int]]]) -> list[Path]:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    generated: list[Path] = []

    rgba = source.convert("RGBA")

    for name, box in slices:
        crop = rgba.crop(box)
        crop_mask = keep_largest_component(build_foreground_mask(crop))
        crop.putalpha(crop_mask)

        trimmed = trim_to_content(crop)
        if "large" in name:
            if "laoma" in name:
                thumb_name = "char_laoma_small"
            elif "meili" in name:
                thumb_name = "char_meili_small"
            else:
                thumb_name = None
        else:
            thumb_name = None

        if PADDING > 0:
            padded = Image.new("RGBA", (trimmed.width + PADDING * 2, trimmed.height + PADDING * 2), (0, 0, 0, 0))
            padded.paste(trimmed, (PADDING, PADDING))
            trimmed = padded

        output_path = OUTPUT_DIR / f"{name}.png"
        trimmed.save(output_path)
        generated.append(output_path)

        if thumb_name:
            thumb = trimmed.copy()
            thumb.thumbnail((220, 260))
            thumb_output_path = OUTPUT_DIR / f"{thumb_name}.png"
            thumb.save(thumb_output_path)
            generated.append(thumb_output_path)

    return generated


def main() -> None:
    source = Image.open(SOURCE)
    generated = save_crops(source, RAW_SLICES)
    print("generated:")
    for path in generated:
        print(path)


if __name__ == "__main__":
    main()
