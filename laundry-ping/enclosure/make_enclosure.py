"""Generate the Laundry Ping printable parts as one plate, as a plain .3mf
and as a Bambu Studio project (_bambu.3mf).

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
LIP_GAP = 0.2       # clearance per side between lip and wall
RIB = 0.35          # crush ribs on the lip stand this far proud (grip = RIB - LIP_GAP)
BOARD_GAP = 0.5     # clearance per side around a board (covers break-off nubs)

# ESP32-C3 SuperMini
ESP_L, ESP_W, ESP_PCB = 22.6, 18.0, 1.2
ESP_UNDER = 1.5         # room under the board for solder joints
ESP_ABOVE = 9.0         # room above the board for wires
ESP_LIP = 2.5
USB_SLOT_W = 13.5       # wide enough for the cable's plug body
CABLE_SLOT = 5.5        # sensor cable slot width

# GY-521 (MPU6050) pod
SEN_L, SEN_W, SEN_PCB = 21.0, 16.0, 1.6
MAG_D, MAG_T = 10.0, 3.0    # disc magnet diameter and thickness
MAG_FIT = 0.4               # added to magnet diameter (holes print small)
MAG_ROOF = 0.8              # plastic between magnet and board
ESP_FLOOR = MAG_T + 0.1 + MAG_ROOF   # thick enough to hold the magnets
SEN_ABOVE = 8.0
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


def lid(inner_l, inner_w, lip_h, mark=None, fingers=(), rib_xs=()):
    """Lid in its assembled pose: plate from z=0 up, lip hanging below.

    fingers: extra (x0, x1, y0, y1, depth) blocks hanging below the plate.
    """
    ol, ow = inner_l + 2 * WALL, inner_w + 2 * WALL
    part = box(-ol / 2, ol / 2, -ow / 2, ow / 2, 0, LID_T)
    l, w = inner_l - 2 * LIP_GAP, inner_w - 2 * LIP_GAP
    # Rounded outer corners keep the lip clear of the blobs printers leave
    # in sharp inside corners.
    r = 1.0
    outer = Manifold.batch_hull([cyl(2 * r, lip_h, sx * (l / 2 - r), sy * (w / 2 - r), -lip_h)
                                 for sx in (-1, 1) for sy in (-1, 1)])
    ring = outer - box(
        -l / 2 + LIP_T, l / 2 - LIP_T, -w / 2 + LIP_T, w / 2 - LIP_T, -lip_h - 1, 1)
    part += ring
    # Crush ribs: tapered so the lid starts easily, then grips as it seats.
    for x in rib_xs:
        for sy in (-1, 1):
            rib = Manifold.cylinder(lip_h, RIB - 0.25 + 0.15, RIB + 0.15, 32)
            part += rib.translate([x, sy * (w / 2 - 0.15), -lip_h])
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
    # Magnet pockets, open to the bottom, same as the sensor pods.
    d = MAG_D + MAG_FIT
    for sx in (-1, 1):
        part -= cyl(d, MAG_T + 0.1 + 1, sx * 6.2, 0, -1)
        part -= Manifold.cylinder(0.5, d / 2 + 0.5, d / 2, 64).translate([sx * 6.2, 0, 0])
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
    fingers = [(-l / 2, -l / 2 + LIP_T, *sorted((sy * (w / 2 - 1), sy * (w / 2 - 5))),
                depth) for sy in (-1, 1)]
    return lid(il, iw, ESP_LIP, fingers=fingers, rib_xs=(-9.0, 5.0))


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
        # Chamfer the mouth so first-layer squish doesn't block the magnet.
        d = MAG_D + MAG_FIT
        part -= Manifold.cylinder(0.5, d / 2 + 0.5, d / 2, 64).translate([sx * 5.8, 1.2, 0])
    # Cable slot in the -y wall, beside the header row.
    part -= box(-SEN_CABLE_SLOT / 2, SEN_CABLE_SLOT / 2, -ow / 2 - 1,
                -iw / 2 + 1, floor + SEN_PCB, top + 1)
    return part


def sensor_lid(mark):
    il, iw = SEN_L + 2 * BOARD_GAP, SEN_W + 2 * BOARD_GAP
    l, w = il - 2 * LIP_GAP, iw - 2 * LIP_GAP
    # The +y lip runs all the way down to pin the board's free edge.
    fingers = [(-l / 2 + 1, l / 2 - 1, w / 2 - LIP_T, w / 2, SEN_ABOVE)]
    return lid(il, iw, SEN_LIP, mark=mark, fingers=fingers, rib_xs=(-7.5, 7.5))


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


CORE_NS = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
PROD_NS = "http://schemas.microsoft.com/3dmanufacturing/production/2015/06"
MODEL_REL = "http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"


def write_bambu_3mf(path, placed):
    """Write a Bambu Studio project: named objects on plate 1, one mesh file
    per object. No printer or filament settings are stored, so Bambu Studio
    keeps whichever printer and filament you already have selected.

    placed: list of (name, trimesh, (x, y)) with meshes resting on z = 0.
    """
    import uuid
    import zipfile

    def uid():
        return str(uuid.uuid4())

    head = (f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<model unit="millimeter" xml:lang="en-US" xmlns="{CORE_NS}" '
            f'xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" '
            f'xmlns:p="{PROD_NS}" requiredextensions="p">\n')
    files, resources, items, rels, settings, instances, assemble = {}, [], [], [], [], [], []
    for i, (name, mesh, (x, y)) in enumerate(placed):
        mesh_id, obj_id = 2 * i + 1, 2 * i + 2
        obj_path = f"/3D/Objects/object_{i + 1}.model"
        verts = "".join(f'     <vertex x="{v[0]:.5f}" y="{v[1]:.5f}" z="{v[2]:.5f}"/>\n'
                        for v in mesh.vertices)
        tris = "".join(f'     <triangle v1="{f[0]}" v2="{f[1]}" v3="{f[2]}"/>\n'
                       for f in mesh.faces)
        files[obj_path[1:]] = (
            head + ' <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n'
            f'  <object id="{mesh_id}" p:UUID="{uid()}" type="model">\n   <mesh>\n'
            f'    <vertices>\n{verts}    </vertices>\n    <triangles>\n{tris}    </triangles>\n'
            '   </mesh>\n  </object>\n </resources>\n <build/>\n</model>\n')
        resources.append(
            f'  <object id="{obj_id}" p:UUID="{uid()}" type="model">\n   <components>\n'
            f'    <component p:path="{obj_path}" objectid="{mesh_id}" p:UUID="{uid()}" '
            f'transform="1 0 0 0 1 0 0 0 1 0 0 0"/>\n   </components>\n  </object>\n')
        items.append(f'  <item objectid="{obj_id}" p:UUID="{uid()}" '
                     f'transform="1 0 0 0 1 0 0 0 1 {x:.4f} {y:.4f} 0" printable="1"/>\n')
        rels.append(f' <Relationship Target="{obj_path}" Id="rel-{i + 1}" Type="{MODEL_REL}"/>\n')
        settings.append(
            f'  <object id="{obj_id}">\n'
            f'    <metadata key="name" value="{name}"/>\n'
            f'    <metadata key="extruder" value="1"/>\n'
            f'    <part id="{mesh_id}" subtype="normal_part">\n'
            f'      <metadata key="name" value="{name}"/>\n'
            f'      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n'
            f'    </part>\n  </object>\n')
        instances.append(
            f'    <model_instance>\n      <metadata key="object_id" value="{obj_id}"/>\n'
            f'      <metadata key="instance_id" value="0"/>\n'
            f'      <metadata key="identify_id" value="{100 + i}"/>\n    </model_instance>\n')
        assemble.append(f'   <assemble_item object_id="{obj_id}" instance_id="0" '
                        f'transform="1 0 0 0 1 0 0 0 1 {x:.4f} {y:.4f} 0" offset="0 0 0" />\n')

    files["3D/3dmodel.model"] = (
        head + ' <metadata name="Application">BambuStudio-01.09.00.70</metadata>\n'
        ' <metadata name="BambuStudio:3mfVersion">1</metadata>\n'
        ' <metadata name="Title">Laundry Ping enclosure</metadata>\n'
        f' <resources>\n{"".join(resources)} </resources>\n'
        f' <build p:UUID="{uid()}">\n{"".join(items)} </build>\n</model>\n')
    files["3D/_rels/3dmodel.model.rels"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.'
        f'openxmlformats.org/package/2006/relationships">\n{"".join(rels)}</Relationships>\n')
    files["_rels/.rels"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.'
        'openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" '
        f'Id="rel-1" Type="{MODEL_REL}"/>\n</Relationships>\n')
    files["[Content_Types].xml"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/'
        'package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.'
        'openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType='
        '"application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="png" '
        'ContentType="image/png"/>\n <Default Extension="gcode" ContentType="text/x.gcode"/>\n</Types>\n')
    files["Metadata/model_settings.config"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n<config>\n' + "".join(settings) +
        '  <plate>\n    <metadata key="plater_id" value="1"/>\n'
        '    <metadata key="plater_name" value="Laundry Ping"/>\n'
        '    <metadata key="locked" value="false"/>\n' + "".join(instances) +
        '  </plate>\n  <assemble>\n' + "".join(assemble) + '  </assemble>\n</config>\n')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name in ["[Content_Types].xml", "_rels/.rels"] + sorted(
                k for k in files if k not in ("[Content_Types].xml", "_rels/.rels")):
            z.writestr(name, files[name])


def main():
    parts = build()
    placed = []
    scene = trimesh.Scene()
    # Lay the six parts out in a 3 x 2 grid around the middle of a 256 mm bed.
    pitch_x, pitch_y, centre = 34.0, 30.0, 128.0
    for i, (name, mesh) in enumerate(parts):
        col, row = i // 2, i % 2
        move = trimesh.transformations.translation_matrix(
            [centre + (col - 1) * pitch_x, centre + (0.5 - row) * pitch_y, 0])
        scene.add_geometry(mesh, node_name=name, geom_name=name, transform=move)
        placed.append((name, mesh, (move[0][3], move[1][3])))
        size = mesh.bounds[1] - mesh.bounds[0]
        print(f"{name:18s} {size[0]:5.1f} x {size[1]:5.1f} x {size[2]:5.1f} mm")
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                       "laundry_ping_enclosure.3mf")
    scene.export(out)
    print("wrote", out)
    bambu = out.replace(".3mf", "_bambu.3mf")
    write_bambu_3mf(bambu, placed)
    print("wrote", bambu)


if __name__ == "__main__":
    main()
