"""
Turns the sculpted draft horse into one that can walk: fewer triangles, its fine detail baked into pictures, and a
skeleton that the ride's gait can move.

    blender --background --python tools/horse/rig.py

Reads assets-raw/draft-horse and writes public/assets/rig/horse.json (the model, in centimeters, facing +z) and the
pictures horse_d.webp (color), horse_n.webp (bumps) and horse_a.webp (creases in red, roughness in green).
"""

import base64
import json
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets-raw/draft-horse/scene.gltf"
TARGET = ROOT / "public/assets/rig"

WITHERS_HEIGHT = 155  # centimeters
WITHERS_SHARE = 0.76  # of the full height, which includes the ears
TRIANGLES = 52000
PICTURE_SIZE = 2048

# Where each bone starts and ends, in centimeters: [to the left, toward the tail, up]. Names and parents are what
# src/actors/horse.js and its neighbors look for. Left legs are mirrored to make the right ones.
MIDDLE = [
    ("Pelvis", None, (0, 77, 124), (0, 101, 128)),
    ("Spine", "Pelvis", (0, 54, 138), (0, 20, 134)),
    ("Spine1", "Spine", (0, 19, 134), (0, -14, 134)),
    ("Spine2", "Spine1", (0, -15, 134), (0, -46, 128)),
    ("Neck", "Spine2", (0, -48, 116), (0, -64, 136)),
    ("Neck1", "Neck", (0, -65, 137), (0, -90, 161)),
    ("Neck2", "Neck1", (0, -91, 162), (0, -113, 176)),
    ("Head", "Neck2", (0, -115, 177), (0, -139, 145)),
    ("Xtra_Mouth", "Head", (0, -120, 156), (0, -138, 133)),
    ("Tail", "Spine", (0, 95, 142), (0, 112, 138)),
    ("Tail1", "Tail", (0, 113, 137), (0, 126, 108)),
    ("Tail2", "Tail1", (0, 127, 106), (0, 132, 69)),
    ("Tail3", "Tail2", (0, 133, 67), (0, 144, 18)),
]
LEFT = [
    ("Ear", "Head", (6, -123, 184), (8, -128, 200)),
    ("Clavicle", "Spine2", (9, -44, 148), (16, -73, 110)),
    ("UpperArm", "Clavicle", (17, -74, 108), (17, -50, 88)),
    ("Forearm", "UpperArm", (17.5, -49, 86), (19, -52, 54)),
    ("Hand", "Forearm", (19, -52, 53), (20.5, -51, 22)),
    ("Finger0", "Hand", (20.5, -51, 21), (21, -56, 10)),
    ("Finger01", "Finger0", (21, -57, 9), (21, -69, 1)),
    ("Thigh", "Spine", (14, 77, 124), (21, 60, 94)),
    ("Calf", "Thigh", (21, 59, 92), (24, 99, 58)),
    ("Foot", "Calf", (24, 100, 56), (26.5, 93, 22)),
    ("Toe0", "Foot", (26.5, 92, 20), (27, 85, 10)),
    ("Toe01", "Toe0", (27, 84, 9), (27, 73, 1)),
]


def log(*words):
    print("[horse]", *words, flush=True)


def select(*things):
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[-1]


def load_sculpture():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE))
    meshes = [thing for thing in bpy.data.objects if thing.type == "MESH"]
    for mesh in meshes:
        world = mesh.matrix_world.copy()
        mesh.parent = None
        mesh.matrix_world = world
    select(*meshes)
    if len(meshes) > 1:
        bpy.ops.object.join()
    horse = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    points = np.empty(len(horse.data.vertices) * 3)
    horse.data.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    low, high = points.min(axis=0), points.max(axis=0)
    scale = WITHERS_HEIGHT / ((high[2] - low[2]) * WITHERS_SHARE)
    middle = (low + high) / 2
    horse.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation((-middle[0], -middle[1], -low[2])))
    horse.name = "sculpture"
    log(f"{len(horse.data.polygons)} triangles, {(high - low) * scale} cm")
    return horse


def copy_of(thing, name):
    copy = thing.copy()
    copy.data = thing.data.copy()
    copy.name = copy.data.name = name
    bpy.context.collection.objects.link(copy)
    return copy


def simplify(sculpture):
    horse = copy_of(sculpture, "horse")
    select(horse)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    fewer = horse.modifiers.new("fewer", "DECIMATE")
    fewer.ratio = TRIANGLES / len(horse.data.polygons)
    bpy.ops.object.modifier_apply(modifier="fewer")
    bpy.ops.object.shade_smooth()
    horse.data.materials.clear()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0015, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    log(f"simplified to {len(horse.data.polygons)} triangles, {len(horse.data.vertices)} points")
    return horse


# --- Pictures ---


def use_graphics_card():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    preferences = bpy.context.preferences.addons["cycles"].preferences
    preferences.compute_device_type = "METAL"
    preferences.get_devices()
    for device in preferences.devices:
        device.use = device.type == "METAL"
    scene.cycles.device = "GPU"
    scene.view_settings.view_transform = "Standard"
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 1.2
    scene.render.bake.max_ray_distance = 3.0
    scene.render.bake.margin = 12


def bake(sculpture, horse, name, kind, samples, is_color=False, **options):
    picture = bpy.data.images.new(name, PICTURE_SIZE, PICTURE_SIZE, float_buffer=not is_color)
    picture.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
    node = horse.active_material.node_tree.nodes["target"]
    node.image = picture
    horse.active_material.node_tree.nodes.active = node
    bpy.context.scene.cycles.samples = samples
    select(sculpture, horse)
    bpy.ops.object.bake(type=kind, **options)
    pixels = np.empty(PICTURE_SIZE * PICTURE_SIZE * 4, np.float32)
    picture.pixels.foreach_get(pixels)
    log("baked", name, pixels.reshape(-1, 4)[:, :3].mean(axis=0).round(3))
    return picture, pixels.reshape(PICTURE_SIZE, PICTURE_SIZE, 4)


def save_picture(picture, name, quality):
    settings = bpy.context.scene.render.image_settings
    settings.file_format = "WEBP"
    settings.color_mode = "RGB"
    settings.quality = quality
    picture.file_format = "WEBP"
    path = TARGET / f"{name}.webp"
    picture.save(filepath=str(path), quality=quality)
    log(f"saved {path.name}, {path.stat().st_size // 1024} KB")


def bake_pictures(sculpture, horse):
    use_graphics_card()
    material = bpy.data.materials.new("coat")
    material.use_nodes = True
    material.node_tree.nodes.new("ShaderNodeTexImage").name = "target"
    horse.data.materials.append(material)
    # Metal has no color of its own for the bake to pick up
    for slot in sculpture.data.materials:
        for node in slot.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                for link in list(node.inputs["Metallic"].links):
                    slot.node_tree.links.remove(link)
                node.inputs["Metallic"].default_value = 0

    color, _ = bake(sculpture, horse, "color", "DIFFUSE", 4, is_color=True, pass_filter={"COLOR"})
    save_picture(color, "horse_d", 86)
    bumps, _ = bake(sculpture, horse, "bumps", "NORMAL", 4)
    save_picture(bumps, "horse_n", 88)
    _, rough = bake(sculpture, horse, "rough", "ROUGHNESS", 4)
    creases, shade = bake(sculpture, horse, "creases", "AO", 64)
    shade = shade.copy()
    shade[:, :, 1] = rough[:, :, 1]
    shade[:, :, 2] = 0
    creases.pixels.foreach_set(shade.ravel())
    save_picture(creases, "horse_a", 80)


# --- Skeleton ---


def build_skeleton():
    armature = bpy.data.armatures.new("skeleton")
    skeleton = bpy.data.objects.new("skeleton", armature)
    bpy.context.collection.objects.link(skeleton)
    select(skeleton)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = list(MIDDLE)
    for side, sign in (("L", 1), ("R", -1)):
        mirrored = lambda place: (place[0] * sign, place[1], place[2])  # noqa: E731
        left_names = {name for name, *_ in LEFT}
        side_name = lambda name: f"Ear_{side}" if name == "Ear" else f"{side}_{name}"  # noqa: E731
        for name, parent, head, tail in LEFT:
            parent = side_name(parent) if parent in left_names else parent
            bones.append((side_name(name), parent, mirrored(head), mirrored(tail)))
    for name, parent, head, tail in bones:
        bone = armature.edit_bones.new(f"horse_{name}")
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = armature.edit_bones[f"horse_{parent}"]
    bpy.ops.object.mode_set(mode="OBJECT")
    return skeleton


def bind(horse, skeleton):
    """
    Ties the skin to the bones. Blender's heat method needs one closed body, which the sculpture with its loose
    locks of hair is not, so a shrink-wrapped stand-in is tied first and the horse copies it.
    """
    body = copy_of(horse, "stand-in")
    select(body)
    body.data.remesh_voxel_size = 1.3
    bpy.ops.object.voxel_remesh()
    select(body, skeleton)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    tied = sum(1 for vertex in body.data.vertices if vertex.groups)
    log(f"stand-in: {tied} of {len(body.data.vertices)} points tied")

    for group in body.vertex_groups:
        horse.vertex_groups.new(name=group.name)
    select(body, horse)
    transfer = horse.modifiers.new("transfer", "DATA_TRANSFER")
    transfer.object = body
    transfer.use_vert_data = True
    transfer.data_types_verts = {"VGROUP_WEIGHTS"}
    transfer.vert_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.modifier_apply(modifier="transfer")
    bpy.data.objects.remove(body)
    smooth_weights(horse)
    horse.parent = skeleton
    horse.modifiers.new("skeleton", "ARMATURE").object = skeleton


def smooth_weights(horse):
    select(horse)
    bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
    bpy.ops.object.vertex_group_smooth(group_select_mode="ALL", factor=0.5, repeat=4)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def save_model(horse, skeleton):
    # The ride's textures count rows from the bottom, glTF from the top
    layer = horse.data.uv_layers.active.data
    uvs = np.empty(len(layer) * 2, np.float32)
    layer.foreach_get("uv", uvs)
    uvs[1::2] = 1 - uvs[1::2]
    layer.foreach_set("uv", uvs)
    for extra in [layer.name for layer in horse.data.uv_layers if not layer.active]:
        horse.data.uv_layers.remove(horse.data.uv_layers[extra])
    select(skeleton, horse)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "horse.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(path),
            use_selection=True,
            export_materials="NONE",
            export_animations=False,
            export_tangents=False,
            export_influence_nb=4,
        )
        model = base64.b64encode(path.read_bytes()).decode()
    path = TARGET / "horse.json"
    path.write_text(json.dumps({"glb": model}, separators=(",", ":")))
    log(f"saved {path.name}, {path.stat().st_size // 1024} KB")


sculpture = load_sculpture()
horse = simplify(sculpture)
bake_pictures(sculpture, horse)
skeleton = build_skeleton()
bind(horse, skeleton)
save_model(horse, skeleton)
if "--keep" in sys.argv:
    bpy.data.objects.remove(sculpture)
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index("--keep") + 1])
