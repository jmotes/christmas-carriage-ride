"""
Works out how light spreads through the town with Blender's path tracer, Cycles.

Reads the scene that /tools/light.html saved into assets-raw/light and writes public/assets/light.json (the light
grid, for everything that moves) and public/assets/surfaceLight.json (light on the surfaces of the town).

    blender --background --python tools/light/bake.py -- [samples]

Every place that needs light gets a tiny triangle of its own, which nothing else can see, and each triangle covers one
pixel of a picture. Blender then bakes that picture, and pixel number n is the light at place number n.
"""

import base64
import gzip
import json
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SCENE = ROOT / "assets-raw/light"
ASSETS = ROOT / "public/assets"

arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
SAMPLES = int(arguments[0]) if arguments else 1024

BRIGHTEST = 4.0  # the same as in src/scene/surfaceLight.js
LAMP_COLOR = np.array([1.0, 0.6, 0.27])
LAMP_RADIUS = 0.07  # meters
LANTERN_SIZE = 0.32  # meters around a lamp within which nothing blocks its light, or its own lantern would
GAP = 0.012  # how far places are lifted off their surface, in meters
PLACE_SIZE = 0.004
# The light just below the horizon would otherwise shine up through the edges of the world
GROUND_GLOW = (0.02, 0.028, 0.045)
WALLED_IN = 0.35  # share of the view that shows the back of things

started = time.time()


def log(*words):
    print(f"[bake {time.time() - started:6.1f}s]", *words, flush=True)


# --- Reading the scene ---

description = json.loads((SCENE / "scene.json").read_text())
raw = (SCENE / "scene.bin").read_bytes()


def read(name, columns=3):
    place = description["lists"][name]
    values = np.frombuffer(raw, "<" + place["type"], place["length"], place["start"])
    return values.reshape(-1, columns)


def to_blender(vectors):
    """The page has y up, Blender has z up."""
    return np.stack([vectors[:, 0], -vectors[:, 2], vectors[:, 1]], axis=1).astype(np.float32)


def make_mesh(name, points, triangles, colors=None, normals=None):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", points.ravel())
    mesh.loops.add(triangles.size)
    mesh.loops.foreach_set("vertex_index", triangles.ravel().astype(np.int32))
    mesh.polygons.add(len(triangles))
    mesh.polygons.foreach_set("loop_start", np.arange(0, triangles.size, 3, dtype=np.int32))
    if colors is not None:
        layer = mesh.color_attributes.new("tint", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.c_[colors, np.ones(len(colors))].astype(np.float32).ravel())
    mesh.update(calc_edges=True)
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def make_material(name, shader, color=None, strength=1.0):
    """A material with a single shader. `color` is a fixed color, or None to use the colors of the mesh."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    surface = nodes.new(shader)
    links.new(surface.outputs[0], output.inputs["Surface"])
    if color is None:
        tint = nodes.new("ShaderNodeVertexColor")
        tint.layer_name = "tint"
        links.new(tint.outputs["Color"], surface.inputs["Color"])
    else:
        surface.inputs["Color"].default_value = (*color, 1)
    if "Strength" in surface.inputs:
        surface.inputs["Strength"].default_value = strength
    return material


# --- Building it in Blender ---

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "METAL"
preferences.get_devices()
for device in preferences.devices:
    device.use = device.type == "METAL"
scene.cycles.device = "GPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_adaptive_sampling = False
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 6
scene.cycles.sample_clamp_indirect = 8
scene.render.bake.margin = 0
scene.render.bake.use_clear = True
scene.view_settings.view_transform = "Raw"

solid_points = to_blender(read("solids.points"))
solid_triangles = read("solids.indices")
is_lantern = np.zeros(len(solid_triangles), bool)
for x, y, z, _ in description["lamps"]:
    is_near = np.linalg.norm(solid_points - (x, -z, y), axis=1) < LANTERN_SIZE
    is_lantern |= is_near[solid_triangles].all(axis=1)
solids = make_mesh("solids", solid_points, solid_triangles[~is_lantern], read("solids.colors"))
solids_material = make_material("solids", "ShaderNodeBsdfDiffuse")
solids.data.materials.append(solids_material)

glows = make_mesh("glows", to_blender(read("glows.points")), read("glows.indices"), read("glows.colors"))
glows.data.materials.append(make_material("glows", "ShaderNodeEmission"))

world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
sky_width, sky_height = description["skySize"]
sky_pixels = read("sky", 4).copy()
sky_pixels[: sky_width * sky_height // 2, :3] = GROUND_GLOW
sky_image = bpy.data.images.new("sky", sky_width, sky_height, float_buffer=True)
sky_image.colorspace_settings.name = "Non-Color"
sky_image.pixels.foreach_set(sky_pixels.ravel())
sky_node = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
sky_node.image = sky_image
background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
world.node_tree.links.new(sky_node.outputs["Color"], background.inputs["Color"])

lamp_objects = []
for x, y, z, power in description["lamps"]:
    light = bpy.data.lights.new("lamp", "POINT")
    light.color = LAMP_COLOR
    # In the page `power` over the squared distance is the light arriving; Blender spreads watts over a sphere
    light.energy = power * 4 * math.pi
    light.shadow_soft_size = LAMP_RADIUS
    lamp = bpy.data.objects.new("lamp", light)
    lamp.location = (x, -z, y)
    bpy.context.collection.objects.link(lamp)
    lamp_objects.append(lamp)

moon_light = bpy.data.lights.new("moon", "SUN")
strongest = max(description["moon"]["light"])
moon_light.color = [value / strongest for value in description["moon"]["light"]]
moon_light.energy = strongest
moon_light.angle = math.radians(0.6)
moon = bpy.data.objects.new("moon", moon_light)
toward_moon = to_blender(np.array([description["moon"]["direction"]]))[0]
from mathutils import Vector  # noqa: E402

moon.rotation_euler = Vector(toward_moon).to_track_quat("Z", "Y").to_euler()
bpy.context.collection.objects.link(moon)

# --- The places to bake ---

lit = description["litPoints"]
lit_normals = to_blender(read("solids.normals"))[:lit]
lit_positions = solid_points[:lit] + lit_normals * GAP
lit_triangles = solid_triangles[(solid_triangles < lit).all(axis=1)]

# Pull each place a little toward the middle of its triangles, out of the corners where walls meet
centers = solid_points[lit_triangles].mean(axis=1)
pull, counts = np.zeros((lit, 3)), np.zeros(lit)
for corner in range(3):
    np.add.at(pull, lit_triangles[:, corner], centers)
    np.add.at(counts, lit_triangles[:, corner], 1)
pull = pull / np.maximum(counts, 1)[:, None] - solid_points[:lit]
distance = np.linalg.norm(pull, axis=1, keepdims=True)
lit_positions = lit_positions + pull * np.minimum(0.25, 0.03 / np.maximum(distance, 1e-6))

grid_points = to_blender(read("grid"))
AXES = np.array([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]], np.float32)
positions = np.concatenate([lit_positions, np.repeat(grid_points, 6, axis=0)]).astype(np.float32)
normals = np.concatenate([lit_normals, np.tile(AXES, (len(grid_points), 1))]).astype(np.float32)

# A few points sit on triangles without any area and have no direction of their own
normals[np.linalg.norm(normals, axis=1) < 0.5] = (0, 0, 1)

count = len(positions)
width = math.ceil(math.sqrt(count))
height = math.ceil(count / width)
log(f"{lit} places on surfaces, {len(grid_points)} in the grid, {len(description['lamps'])} lamps")

side = np.where(np.abs(normals[:, 2:3]) < 0.9, [[0, 0, 1]], [[1, 0, 0]])
across = np.cross(side, normals)
across /= np.linalg.norm(across, axis=1, keepdims=True)
along = np.cross(normals, across)
corners = np.stack(
    [positions - (across + along) * PLACE_SIZE, positions + (across - along) * PLACE_SIZE, positions + along * PLACE_SIZE],
    axis=1,
).astype(np.float32)
places = make_mesh("places", corners.reshape(-1, 3), np.arange(count * 3).reshape(-1, 3))
column, row = np.arange(count) % width, np.arange(count) // width
pixel_corners = np.array([[0.02, 0.02], [0.98, 0.02], [0.5, 0.98]])
uvs = (np.stack([column, row], axis=1)[:, None, :] + pixel_corners[None]) / [width, height]
places.data.uv_layers.new(name="pixels").data.foreach_set("uv", uvs.astype(np.float32).ravel())
for ray in ("camera", "diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
    setattr(places, f"visible_{ray}", False)

picture = bpy.data.images.new("light", width, height, float_buffer=True, alpha=False)
picture.colorspace_settings.name = "Non-Color"
white = make_material("white", "ShaderNodeBsdfDiffuse", (1, 1, 1))
picture_node = white.node_tree.nodes.new("ShaderNodeTexImage")
picture_node.image = picture
white.node_tree.nodes.active = picture_node
places.data.materials.append(white)
bpy.context.view_layer.objects.active = places
places.select_set(True)


def bake(passes):
    """The light arriving at every place, as an array of rgb."""
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0)
    pixels = np.empty(width * height * 4, np.float32)
    picture.pixels.foreach_get(pixels)
    # Baked light is what a white surface sends on, which is the light arriving over pi
    return pixels.reshape(-1, 4)[:count, :3] * math.pi


def shine(sky, lamps, moonlight, glow):
    background.inputs["Strength"].default_value = 1.0 if sky else 0.0
    glows.hide_render = not glow
    moon.hide_render = not moonlight
    for lamp in lamp_objects:
        lamp.hide_render = not lamps


# --- Baking ---

shine(sky=True, lamps=False, moonlight=False, glow=True)
soft = bake({"DIRECT", "INDIRECT"})
log("sky and windows, average", soft[:lit].mean(axis=0).round(4))

shine(sky=False, lamps=True, moonlight=True, glow=False)
soft = soft + bake({"INDIRECT"})
log("with light bouncing off walls and snow, average", soft[:lit].mean(axis=0).round(4))

shine(sky=False, lamps=True, moonlight=False, glow=False)
scene.cycles.samples = max(64, SAMPLES // 4)
with_shadows = bake({"DIRECT"})[:, 0]
solids.hide_render = True
without_shadows = bake({"DIRECT"})[:, 0]
solids.hide_render = False
lamp_share = np.where(without_shadows > 1e-3, with_shadows / np.maximum(without_shadows, 1e-3), 1).clip(0, 1)
log("lamp shadows, average share of light", lamp_share[:lit].mean().round(3))

# Seen from inside a wall, everything shows its back
nodes, links = solids_material.node_tree.nodes, solids_material.node_tree.links
geometry = nodes.new("ShaderNodeNewGeometry")
backs = nodes.new("ShaderNodeEmission")
links.new(geometry.outputs["Backfacing"], backs.inputs["Color"])
links.new(backs.outputs[0], next(node for node in nodes if node.type == "OUTPUT_MATERIAL").inputs["Surface"])
shine(sky=False, lamps=False, moonlight=False, glow=False)
walled_in = bake({"DIRECT"})[:, 0] / math.pi > WALLED_IN
log(f"{walled_in[:lit].mean():.1%} of the places on surfaces are inside something")

# --- Surfaces ---


def fill_hidden(values, hidden, triangles, passes=12):
    """Gives hidden points the average of their neighbors in the mesh, one ring of points further in each pass."""
    ends = np.concatenate([triangles[:, [0, 1]], triangles[:, [1, 2]], triangles[:, [2, 0]]])
    start, end = np.concatenate([ends, ends[:, ::-1]]).T
    values, hidden = values.copy(), hidden.copy()
    for _ in range(passes):
        useful = hidden[start] & ~hidden[end]
        neighbors = np.bincount(start[useful], minlength=len(values))
        reached = neighbors > 0
        for channel in range(values.shape[1]):
            total = np.bincount(start[useful], values[end[useful], channel], minlength=len(values))
            values[reached, channel] = total[reached] / neighbors[reached]
        hidden &= ~reached
    return values


surface = np.concatenate([soft[:lit], lamp_share[:lit, None]], axis=1)
surface = fill_hidden(surface, walled_in[:lit], lit_triangles)
light = np.sqrt((surface[:, :3] / BRIGHTEST).clip(0, 1))
encoded = np.concatenate([light, surface[:, 3:]], axis=1)
encoded = np.round(encoded * 127).astype(np.uint8)
# All zeros means "no baked light here", so the darkest surface is still one step above that
encoded[:, 1] = np.maximum(encoded[:, 1], 1)


def save(name, data):
    path = ASSETS / name
    path.write_text(json.dumps({"d": base64.b64encode(data).decode()}, separators=(",", ":")))
    log(f"saved {path.relative_to(ROOT)}, {path.stat().st_size / 1e6:.1f} MB")


# Red and blue are mostly close to green, so the differences pack much smaller
red, green, blue, share = encoded.T
save("surfaceLight.json", gzip.compress(np.concatenate([red - green, green, blue - green, share]).tobytes(), 9, mtime=0))

# --- The grid ---

faces = soft[lit:].reshape(-1, 6, 3)
hidden = walled_in[lit:].reshape(-1, 6).mean(axis=1) > 0.3
blocks = np.stack(
    [faces.mean(axis=1), *[(faces[:, axis * 2] - faces[:, axis * 2 + 1]) / 2 for axis in range(3)]], axis=1
)
size_x, size_y, size_z = description["gridSize"]
number = np.arange(len(faces)).reshape(size_z, size_y, size_x)
pairs = np.concatenate(
    [
        np.stack([number[:, :, :-1].ravel(), number[:, :, 1:].ravel()], axis=1),
        np.stack([number[:, :-1].ravel(), number[:, 1:].ravel()], axis=1),
        np.stack([number[:-1].ravel(), number[1:].ravel()], axis=1),
    ]
)
blocks = fill_hidden(blocks.reshape(-1, 12), hidden, np.c_[pairs, pairs[:, 0]], passes=6).reshape(-1, 4, 3)
rgba = np.ones((4, len(faces), 4), np.float16)
rgba[:, :, :3] = blocks.transpose(1, 0, 2)
save("light.json", rgba.tobytes())
log("done")
