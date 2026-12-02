"""Generate the Laundry Ping printable parts as one .3mf plate.

Parts: ESP32-C3 SuperMini case (base + lid) and two sensor pods (base + lid
each) for GY-521 boards, with magnet pockets in the pod bases.

    pip install manifold3d trimesh lxml networkx numpy
    python make_enclosure.py

All dimensions are millimetres. Change the numbers in the DIMENSIONS block
and re-run if your boards or magnets differ.
"""
import os

import numpy as np
import trimesh
from manifold3d import Manifold

# ---------------------------------------------------------------- DIMENSIONS
WALL = 1.6          # wall thickness
LID_T = 1.6         # lid plate thickness
LIP_T = 1.2         # thickness of the lip that plugs into the base
LIP_GAP = 0.15      # clearance per side between lip and wall
BOARD_GAP = 0.3     # clearance per side around a board

# ESP32-C3 SuperMini
ESP_L, ESP_W, ESP_PCB = 22.6, 18.0, 1.2
ESP_FLOOR = 1.2
ESP_UNDER = 1.5         # room under the board for solder joints
ESP_ABOVE = 8.0         # room above the board for wires
ESP_LIP = 2.5
USB_SLOT_W = 12.5       # wide enough for the cable's plug body
CABLE_SLOT = 5.5        # sensor cable slot width

# GY-521 (MPU6050) pod
SEN_L, SEN_W, SEN_PCB = 21.0, 16.0, 1.6
MAG_D, MAG_T = 10.0, 3.0    # disc magnet diameter and thickness
MAG_FIT = 0.2               # added to magnet diameter
MAG_ROOF = 0.8              # plastic between magnet and board
SEN_ABOVE = 7.0
SEN_LIP = 2.0
SOLDER_TRENCH_W, SOLDER_TRENCH_D = 3.0, 1.5
SEN_CABLE_SLOT = 6.0
# ---------------------------------------------------------------------------


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl(d, h, x, y, z):
    return Manifold.cylinder(h, d / 2, d / 2, 64).translate([x, y, z])


def stroke(points, width, z0, z1):
    """A polyline drawn with a round pen, extruded from z0 to z1."""
    out = Manifold()
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        a = cyl(width, z1 - z0, ax, ay, z0)
        b = cyl(width, z1 - z0, bx, by, z0)
        out += Manifold.batch_hull([a, b])
    return out


def letter(ch, height, z0, z1, pen=1.2):
    h, w = height / 2, height * 0.36
    if ch == "W":
        pts = [(-w, h), (-w / 2, -h), (0, h * 0.2), (w / 2, -h), (w, h)]
    elif ch == "D":
        r = h
        arc = [(-w + r * 0.9 * np.cos(a), r * np.sin(a))
               for a in np.linspace(np.pi / 2, -np.pi / 2, 14)]
        pts = [(-w, -h), (-w, h)] + arc + [(-w, -h)]
    else:
        raise ValueError(ch)
    return stroke(pts, pen, z0, z1)


def lid(inner_l, inner_w, lip_h, mark=None, fingers=()):
    """Lid in its assembled pose: plate from z=0 up, lip hanging below.

    fingers: extra (x0, x1, y0, y1, depth) blocks hanging below the plate.
    """
    ol, ow = inner_l + 2 * WALL, inner_w + 2 * WALL
    part = box(-ol / 2, ol / 2, -ow / 2, ow / 2, 0, LID_T)
    l, w = inner_l - 2 * LIP_GAP, inner_w - 2 * LIP_GAP
    ring = box(-l / 2, l / 2, -w / 2, w / 2, -lip_h, 0) - box(
        -l / 2 + LIP_T, l / 2 - LIP_T, -w / 2 + LIP_T, w / 2 - LIP_T, -lip_h - 1, 1)
    part += ring
    for x0, x1, y0, y1, depth in fingers:
        part += box(x0, x1, y0, y1, -depth, 0)
    if mark:
        part -= letter(mark, min(ow, ol) * 0.42, LID_T - 0.4, LID_T + 1)
    return part


def esp_base():
    il, iw = ESP_L + 2 * BOARD_GAP, ESP_W + 2 * BOARD_GAP
    board_z = ESP_FLOOR + ESP_UNDER
    top = board_z + ESP_PCB + ESP_ABOVE
    ol, ow = il + 2 * WALL, iw + 2 * WALL
    part = box(-ol / 2, ol / 2, -ow / 2, ow / 2, 0, top)
    part -= box(-il / 2, il / 2, -iw / 2, iw / 2, ESP_FLOOR, top + 1)
    # Corner ledges the board rests on. The corner pins are unused, so the
    # solder joints on 3V3, GND, 6 and 7 hang free between them.
    for sx in (-1, 1):
        for sy in (-1, 1):
            x0, x1 = sorted((sx * il / 2, sx * (il / 2 - 2.2)))
            y0, y1 = sorted((sy * iw / 2, sy * (iw / 2 - 3.5)))
            part += box(x0, x1, y0, y1, ESP_FLOOR, board_z)
    # USB-C opening in the +x wall, open to the top so it prints unsupported.
    part -= box(il / 2 - 1, ol / 2 + 1, -USB_SLOT_W / 2, USB_SLOT_W / 2,
                board_z - 1.0, top + 1)
    # One cable slot in each long wall, toward the back.
    for sy in (-1, 1):
        y0, y1 = sorted((sy * (iw / 2 - 1), sy * (ow / 2 + 1)))
        part -= box(-3 - CABLE_SLOT / 2, -3 + CABLE_SLOT / 2, y0, y1,
                    board_z + ESP_PCB + 0.5, top + 1)
    return part


def esp_lid():
    il, iw = ESP_L + 2 * BOARD_GAP, ESP_W + 2 * BOARD_GAP
    l, w = il - 2 * LIP_GAP, iw - 2 * LIP_GAP
    # Two fingers at the back corners stop the board lifting out of place.
    depth = ESP_ABOVE - 1.5
    fingers = [(-l / 2, -l / 2 + LIP_T, sy * w / 2 - (4 if sy > 0 else 0),
                sy * w / 2 + (0 if sy > 0 else 4), depth) for sy in (-1, 1)]
    return lid(il, iw, ESP_LIP, fingers=fingers)


def sensor_base():
    il, iw = SEN_L + 2 * BOARD_GAP, SEN_W + 2 * BOARD_GAP
    floor = MAG_T + 0.1 + MAG_ROOF
    top = floor + SEN_PCB + SEN_ABOVE
    ol, ow = il + 2 * WALL, iw + 2 * WALL
    part = box(-ol / 2, ol / 2, -ow / 2, ow / 2, 0, top)
    part -= box(-il / 2, il / 2, -iw / 2, iw / 2, floor, top + 1)
    # Relief under the header row (the -y long edge) for solder joints.
    part -= box(-il / 2, il / 2, -iw / 2, -iw / 2 + SOLDER_TRENCH_W,
                floor - SOLDER_TRENCH_D, floor + 1)
    # Magnet pockets, open to the bottom so the magnets touch the machine.
    for sx in (-1, 1):
        part -= cyl(MAG_D + MAG_FIT, MAG_T + 0.1 + 1, sx * 5.8, 1.2, -1)
    # Cable slot in the -y wall, beside the header row.
    part -= box(-SEN_CABLE_SLOT / 2, SEN_CABLE_SLOT / 2, -ow / 2 - 1,
                -iw / 2 + 1, floor + SEN_PCB, top + 1)
    return part


def sensor_lid(mark):
    il, iw = SEN_L + 2 * BOARD_GAP, SEN_W + 2 * BOARD_GAP
    l, w = il - 2 * LIP_GAP, iw - 2 * LIP_GAP
    # The +y lip runs all the way down to pin the board's free edge.
    fingers = [(-l / 2, l / 2, w / 2 - LIP_T, w / 2, SEN_ABOVE)]
    return lid(il, iw, SEN_LIP, mark=mark, fingers=fingers)


def to_trimesh(m, flip=False):
    if flip:  # lids print plate-down
        m = m.rotate([180, 0, 0])
    bb = m.bounding_box()
    m = m.translate([-(bb[0] + bb[3]) / 2, -(bb[1] + bb[4]) / 2, -bb[2]])
    mesh = m.to_mesh()
    t = trimesh.Trimesh(vertices=np.asarray(mesh.vert_properties)[:, :3],
                        faces=np.asarray(mesh.tri_verts), process=True)
    assert t.is_watertight and t.is_winding_consistent, "mesh is not printable"
    return t


def build():
    return [
        ("esp_case_base", to_trimesh(esp_base())),
        ("esp_case_lid", to_trimesh(esp_lid(), flip=True)),
        ("washer_pod_base", to_trimesh(sensor_base())),
        ("washer_pod_lid_W", to_trimesh(sensor_lid("W"), flip=True)),
        ("dryer_pod_base", to_trimesh(sensor_base())),
        ("dryer_pod_lid_D", to_trimesh(sensor_lid("D"), flip=True)),
    ]


def main():
    parts = build()
    scene = trimesh.Scene()
    # Lay the six parts out in a 3 x 2 grid around the middle of a 256 mm bed.
    pitch_x, pitch_y, centre = 34.0, 30.0, 128.0
    for i, (name, mesh) in enumerate(parts):
        col, row = i // 2, i % 2
        move = trimesh.transformations.translation_matrix(
            [centre + (col - 1) * pitch_x, centre + (0.5 - row) * pitch_y, 0])
        scene.add_geometry(mesh, node_name=name, geom_name=name, transform=move)
        size = mesh.bounds[1] - mesh.bounds[0]
        print(f"{name:18s} {size[0]:5.1f} x {size[1]:5.1f} x {size[2]:5.1f} mm")
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                       "laundry_ping_enclosure.3mf")
    scene.export(out)
    print("wrote", out)


if __name__ == "__main__":
    main()
