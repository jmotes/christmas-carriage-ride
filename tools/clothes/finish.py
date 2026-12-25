"""
Turns draped clothes into something light enough for the ride: simple shapes that carry the detail in pictures.
"""

import base64
import json

import bpy
import numpy as np
from cloth import apply_modifiers, from_blender, log, make_mesh, points_of, select, strongest_four, to_blender
from figure import RIG, blend_moves, unskin
from figure import skin as skin_points
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PICTURE_SIZE = 1024
CUT_LAYERS = {"cut from the side": [0, 1], "cut from above": [2, 0]}
BLANK = {"NORMAL": (0.5, 0.5, 1), "AO": (1, 0, 0)}
TRIANGLES = {"coat": 4600, "skirt": 3600, "cape": 1700}


def simplify(garment):
    """
    The same cloth with far fewer triangles. It keeps the places it was cut from in spare picture coordinates, because
    a sleeve that rests against the side can only be told from it there.
    """
    simple = garment.settled.copy()
    simple.data = garment.settled.data.copy()
    simple.name = f"{garment.name} simple"
    bpy.context.collection.objects.link(simple)
    select(simple)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode="OBJECT")
    vertex = np.empty(len(simple.data.loops), int)
    simple.data.loops.foreach_get("vertex_index", vertex)
    for name, axes in CUT_LAYERS.items():
        layer = simple.data.uv_layers.new(name=name)
        layer.data.foreach_set("uv", garment.shape[vertex][:, axes].astype(np.float32).ravel())
    fewer = simple.modifiers.new("fewer", "DECIMATE")
    fewer.ratio = min(1, TRIANGLES[garment.name] / len(simple.data.polygons))
    apply_modifiers(simple)
    cut = np.zeros((len(simple.data.vertices), 3))
    vertex = np.empty(len(simple.data.loops), int)
    simple.data.loops.foreach_get("vertex_index", vertex)
    for name, axes in CUT_LAYERS.items():
        layer = simple.data.uv_layers[name]
        places = np.empty(len(vertex) * 2, np.float32)
        layer.data.foreach_get("uv", places)
        cut[vertex[:, None], axes] = places.reshape(-1, 2)
    for name in CUT_LAYERS:
        simple.data.uv_layers.remove(simple.data.uv_layers[name])
    return simple, cut, copied_weights(cut, garment.shape, garment.weights)


def unwrap(things):
    select(*things)
    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.2, island_margin=0.004, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")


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
    bake = scene.render.bake
    bake.use_selected_to_active = True
    bake.use_clear = False
    bake.cage_extrusion = 0.006
    bake.max_ray_distance = 0.014
    bake.margin = 6


def make_material(name, picture):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    target = nodes.new("ShaderNodeTexImage")
    target.image = picture
    nodes.active = target
    return material


def bake_pictures(name, garments, scarves):
    """
    Draws the bumps, shade and braid that the simple shapes wear. `garments` lists each as [simple shape, where it was
    cut from, detailed cloth, where that was cut from, braid]; `scarves` lists pairs of simple and detailed knitting.
    """
    use_graphics_card()
    scene = bpy.context.scene
    pictures = {}
    for kind, blank in BLANK.items():
        picture = bpy.data.images.new(kind, PICTURE_SIZE, PICTURE_SIZE, float_buffer=True)
        picture.colorspace_settings.name = "Non-Color"
        picture.pixels.foreach_set(np.tile(np.array([*blank, 1], np.float32), PICTURE_SIZE**2))
        pictures[kind] = picture

    simples = [simple for simple, *_ in [*garments, *scarves]]
    for simple in simples:
        simple.hide_render = True
    for simple, fine in scarves:
        select(fine)
        bpy.ops.object.shade_smooth()
    for simple, fine in scarves:
        simple.hide_render = False
        for kind, samples in (("NORMAL", 1), ("AO", 48)):
            simple.data.materials.clear()
            simple.data.materials.append(make_material(kind, pictures[kind]))
            scene.cycles.samples = samples
            select(fine, simple)
            bpy.ops.object.bake(type=kind, use_clear=False)
        simple.hide_render = True
    painted = {kind: pixels_of(picture) for kind, picture in pictures.items()}

    scene.cycles.samples = 48
    for simple, simple_cut, fine, fine_cut, braid in garments:
        fields = np.concatenate([normals_of(fine), shade_of(fine)[:, None], braid[:, None]], axis=1)
        texels, bumps, shade, trim = transfer(simple, simple_cut, fine, fine_cut, fields)
        fill_with_margin(painted["NORMAL"], texels, bumps * 0.5 + 0.5, BLANK["NORMAL"])
        fill_with_margin(painted["AO"], texels, np.stack([shade, trim, np.zeros(len(trim))], axis=1), BLANK["AO"])
    painted["AO"][:, 2] = 0

    for kind, picture in pictures.items():
        full = np.concatenate([painted[kind], np.ones((PICTURE_SIZE**2, 1), np.float32)], axis=1)
        picture.pixels.foreach_set(full.astype(np.float32).ravel())
    save_picture(pictures["NORMAL"], f"{name}_wear_n", 86)
    save_picture(pictures["AO"], f"{name}_wear_a", 78)


def pixels_of(picture):
    pixels = np.empty(PICTURE_SIZE**2 * 4, np.float32)
    picture.pixels.foreach_get(pixels)
    pixels = pixels.reshape(-1, 4)[:, :3].copy()
    if picture.name.startswith("AO"):
        pixels[:, 1] = 0  # scarves have no braid
    return pixels


def normals_of(thing):
    normals = np.empty(len(thing.data.vertices) * 3)
    thing.data.vertices.foreach_get("normal", normals)
    return normals.reshape(-1, 3)


def shade_of(thing):
    """
    How much open sky each point of the cloth sees, 0 to 1.
    """
    colors = thing.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    thing.data.color_attributes.active_color = colors
    select(thing)
    bpy.ops.object.shade_smooth()
    thing.data.materials.clear()
    thing.data.materials.append(bpy.data.materials.new("plain"))
    bake = bpy.context.scene.render.bake
    bake.use_selected_to_active = False
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    bake.use_selected_to_active = True
    shade = np.empty(len(thing.data.vertices) * 4, np.float32)
    thing.data.color_attributes["shade"].data.foreach_get("color", shade)
    return shade.reshape(-1, 4)[:, 0].astype(float)


def triangles_of(thing):
    """
    The points and the corners (points with their own picture place) of each triangle.
    """
    mesh = thing.data
    mesh.calc_loop_triangles()
    points, corners = (np.empty(len(mesh.loop_triangles) * 3, int) for _ in range(2))
    mesh.loop_triangles.foreach_get("vertices", points)
    mesh.loop_triangles.foreach_get("loops", corners)
    return points.reshape(-1, 3), corners.reshape(-1, 3)


def texels_in(uv):
    """
    Every pixel of the picture that lies in a triangle: its number, the triangle's, and the shares of the corners.
    """
    found = []
    for number, corners in enumerate(uv * PICTURE_SIZE - 0.5):
        low = np.floor(corners.min(axis=0)).astype(int).clip(0, PICTURE_SIZE - 1)
        high = np.ceil(corners.max(axis=0)).astype(int).clip(0, PICTURE_SIZE - 1)
        (ax, ay), (bx, by), (cx, cy) = corners
        area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(area) < 1e-9:
            continue
        x, y = np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1))
        x, y = x.ravel(), y.ravel()
        second = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area
        third = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area
        shares = np.stack([1 - second - third, second, third], axis=1)
        inside = shares.min(axis=1) > -0.02
        found.append((y[inside] * PICTURE_SIZE + x[inside], np.full(inside.sum(), number), shares[inside]))
    return [np.concatenate(column) for column in zip(*found)]


def transfer(simple, simple_cut, fine, fine_cut, fields):
    """
    Looks up the detailed cloth for every pixel of a simple shape. Both are compared as they were cut, where a sleeve
    is well clear of the side it later rests against. `fields` are the detailed cloth's normal, shade and braid.
    """
    points, corners = triangles_of(simple)
    uv = np.empty(len(simple.data.loops) * 2, np.float32)
    simple.data.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)[corners].astype(float)
    texels, triangle, shares = texels_in(uv)
    places = np.einsum("tc,tcx->tx", shares, simple_cut[points[triangle]])

    fine_points, _ = triangles_of(fine)
    tree = BVHTree.FromPolygons(fine_cut.tolist(), fine_points.tolist())
    hits = [tree.find_nearest(place) for place in places.tolist()]
    spots = np.array([hit[0] for hit in hits])
    around = fine_points[[hit[2] for hit in hits]]
    a, b, c = np.moveaxis(fine_cut[around], 1, 0)
    face = np.cross(b - a, c - a)
    size = np.maximum((face * face).sum(axis=1), 1e-20)
    second = (np.cross(spots - a, c - a) * face).sum(axis=1) / size
    third = (np.cross(b - a, spots - a) * face).sum(axis=1) / size
    near = np.stack([1 - second - third, second, third], axis=1).clip(0, 1)
    values = np.einsum("tc,tcf->tf", near / near.sum(axis=1, keepdims=True), fields[around])
    wanted = values[:, :3] / np.linalg.norm(values[:, :3], axis=1, keepdims=True)

    # The same directions three.js derives from the picture's place on the surface
    normal = np.einsum("tc,tcx->tx", shares, normals_of(simple)[points[triangle]])
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    draped = points_of(simple)[points]
    edge1, edge2 = (draped[:, k] - draped[:, 0] for k in (1, 2))
    across1, across2 = (uv[:, k] - uv[:, 0] for k in (1, 2))
    first, last = np.cross(edge2[triangle], normal), np.cross(normal, edge1[triangle])
    axes = [first * across1[triangle, k, None] + last * across2[triangle, k, None] for k in (0, 1)]
    longest = np.sqrt(np.maximum((axes[0] ** 2).sum(axis=1), (axes[1] ** 2).sum(axis=1)))[:, None] + 1e-20
    frame = np.stack([axes[0] / longest, axes[1] / longest, normal], axis=2)
    usable = abs(np.linalg.det(frame)) > 0.02
    frame[~usable] = np.eye(3)
    bumps = np.linalg.solve(frame, wanted[:, :, None])[:, :, 0]
    bumps[~usable] = (0, 0, 1)
    bumps[:, 2] = np.maximum(bumps[:, 2], 0.15)
    bumps /= np.linalg.norm(bumps, axis=1, keepdims=True)
    return texels, bumps, values[:, 3], values[:, 4]


def fill_with_margin(picture, texels, colors, blank, margin=5):
    """
    Writes pixels, and repeats those on the rim a little way out so that no seam shows when the picture is blurred.
    """
    picture[texels] = colors
    square = picture.reshape(PICTURE_SIZE, PICTURE_SIZE, 3)
    known = np.zeros(PICTURE_SIZE**2, bool)
    known[texels] = True
    known = known.reshape(PICTURE_SIZE, PICTURE_SIZE)
    empty = (abs(square - np.array(blank)) < 1e-3).all(axis=2) & ~known
    for _ in range(margin):
        for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            reached = np.roll(known, step, axis) & empty
            square[reached] = np.roll(square, step, axis)[reached]
            known, empty = known | reached, empty & ~reached


def save_picture(picture, name, quality):
    settings = bpy.context.scene.render.image_settings
    settings.file_format = "WEBP"
    settings.color_mode = "RGB"
    picture.file_format = "WEBP"
    path = RIG / f"{name}.webp"
    picture.save(filepath=str(path), quality=quality)
    log(f"saved {path.name}, {path.stat().st_size // 1024} KB")


def add_thickness(simple, weights, thickness):
    """
    Folds a narrow strip of cloth inward along every open edge. Returns the weights for all points.
    """
    rim = simple.modifiers.new("rim", "SOLIDIFY")
    rim.thickness, rim.offset = thickness, -1
    rim.use_rim, rim.use_rim_only = True, True
    before = points_of(simple)
    apply_modifiers(simple)
    # Points of the strip move with the edge they were folded from
    folded = points_of(simple)[len(before) :]
    source = np.arange(len(before))
    if len(folded):
        nearest = [np.linalg.norm(before - place, axis=1).argmin() for place in folded]
        source = np.concatenate([source, nearest])
    return weights[source]


def corners_of(thing):
    """
    The mesh as separate points wherever the picture or the shading has a seam.
    """
    mesh = thing.data
    mesh.calc_loop_triangles()
    loops = len(mesh.loops)
    vertex = np.empty(loops, int)
    mesh.loops.foreach_get("vertex_index", vertex)
    uv = np.zeros(loops * 2, np.float32)
    if mesh.uv_layers.active:
        mesh.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    normal = np.empty(loops * 3, np.float32)
    mesh.corner_normals.foreach_get("vector", normal)
    normal = normal.reshape(-1, 3)
    triangles = np.empty(len(mesh.loop_triangles) * 3, int)
    mesh.loop_triangles.foreach_get("loops", triangles)
    keys = np.concatenate([vertex[:, None], np.round(uv * 8192), np.round(normal * 50)], axis=1).astype(int)
    _, first, number = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    return vertex[first], uv[first], normal[first], number.ravel()[triangles].reshape(-1, 3)


def copied_weights(points, source_points, source_weights):
    """
    Weights from the nearest three points of the cloth a simple shape was made from.
    """
    result = np.empty((len(points), source_weights.shape[1]))
    for start in range(0, len(points), 1000):
        distance = np.linalg.norm(points[start : start + 1000, None] - source_points[None], axis=2)
        nearest = np.argpartition(distance, 3, axis=1)[:, :3]
        closeness = 1 / (np.take_along_axis(distance, nearest, axis=1) + 1e-4)
        closeness /= closeness.sum(axis=1, keepdims=True)
        result[start : start + 1000] = np.einsum("pn,pnb->pb", closeness, source_weights[nearest])
    return result


def pack(values, kind):
    return base64.b64encode(np.ascontiguousarray(values).astype(kind).tobytes()).decode()


def packed_part(thing, weights, moves):
    """
    One garment ready to save, taken from the draped pose back to the pose the body's skin is stored in.
    """
    vertex, uv, normal, triangles = corners_of(thing)
    joints, strongest = strongest_four(weights)
    joints, strongest = joints[vertex], strongest[vertex]
    points = unskin(from_blender(points_of(thing)[vertex]), joints, strongest, moves)
    turns = blend_moves(moves, joints, strongest)[:, :3, :3]
    normal = np.einsum("vji,vj->vi", turns, from_blender(normal))
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    low, high = points.min(axis=0), points.max(axis=0)
    log(thing.name, len(points), "points", len(triangles), "triangles")
    return {
        "low": low.round(3).tolist(),
        "size": (high - low).round(3).tolist(),
        "position": pack(np.round((points - low) / (high - low).round(3) * 65535).clip(0, 65535), "<u2"),
        "normal": pack(np.round(normal * 127), "i1"),
        # The ride's pictures count rows from the bottom, as Blender does
        "uv": pack(np.round(uv.clip(0, 1) * 65535), "<u2"),
        "bones": pack(joints, "u1"),
        "weights": pack(np.round(strongest * 255), "u1"),
        "index": pack(triangles, "<u2"),
    }


def tucked_hair(dressing, collar):
    """
    Which triangles are long hair below the collar, which is worn inside the clothes.
    """
    below = dressing.stages[-1][:, 2] < collar + 0.03 * dressing.scale
    return (dressing.is_loose_hair() & below)[dressing.triangles].any(axis=1)


def under_long_skirt(dressing):
    """
    Which triangles are legs and shoes. Under a skirt that reaches the ground they would only poke through as it swings.
    """
    legs = [any(part in name for part in ("Thigh", "Calf", "Foot", "Toe")) for name in dressing.bone_names]
    return np.array(legs)[dressing.triangles].any(axis=1)


def covered_triangles(dressing, garments, shows_legs, has_long_skirt):
    """
    Which of the body's triangles nobody can see under the clothes, as bits, separately for body, head and hair.
    """
    points, faces, first = [], [], 0
    for garment in garments:
        points += garment.final.tolist()
        faces += [[i + first for i in polygon.vertices] for polygon in garment.settled.data.polygons]
        first = len(points)
    tree = BVHTree.FromPolygons(points, faces)
    skin = dressing.stages[-1]
    figure = make_mesh("skin", skin, dressing.triangles)
    normals = np.empty(len(skin) * 3)
    figure.data.vertices.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    bpy.data.objects.remove(figure)
    covered = np.zeros(len(skin), bool)
    always_seen = ("Finger", "Hand", "Foot", "Toe", "Eye", "Lip", "Jaw", "Mouth", "Brow", "Cheek", "Nose")
    for i, (point, normal) in enumerate(zip(skin, normals)):
        if any(part in dressing.bone_names[i] for part in always_seen):
            continue
        # Loose cloth may hang far off, so look around as well as straight out
        side = np.cross(normal, (0, 0, 1))
        side /= np.linalg.norm(side) or 1
        rays = [normal, normal + 0.6 * side, normal - 0.6 * side, normal + (0, 0, 0.6), normal - (0, 0, 0.35)]
        origin = Vector(point) - Vector(normal) * 0.01
        hits = [tree.ray_cast(origin, Vector(ray).normalized(), 0.6)[0] is not None for ray in rays]
        covered[i] = hits[0] and sum(hits) >= 4
    # The figures' own jackets never show, even where they stand off further than the new clothes
    replaced = ["Spine", "Clavicle", "UpperArm", "Pelvis"] + ([] if shows_legs else ["Thigh"])
    collar = to_blender(dressing.posed_places[dressing.figure.bone("Neck")][:3, 3])[2]
    below_collar = skin[:, 2] < collar - 0.01 * dressing.scale
    covered |= below_collar & np.array([any(part in name for part in replaced) for name in dressing.bone_names])
    hidden = covered[dressing.triangles].all(axis=1) | tucked_hair(dressing, collar)
    if has_long_skirt:
        hidden |= under_long_skirt(dressing)
    body_count = len(dressing.figure.parts["body"]["triangles"])
    log(f"{hidden.sum()} of {len(hidden)} body triangles are under cloth")
    hidden_hair = np.zeros(0, bool)
    if hair := dressing.figure.parts.get("opacity"):
        places = to_blender(skin_points(hair["points"], hair["joints"], hair["weights"], dressing.moves[-1]))
        hidden_hair = (places[:, 2] < collar + 0.03 * dressing.scale)[hair["triangles"]].any(axis=1)
    return {
        "opacity": pack(np.packbits(hidden_hair, bitorder="little"), "u1"),
        "body": pack(np.packbits(hidden[:body_count], bitorder="little"), "u1"),
        "head": pack(np.packbits(hidden[body_count:], bitorder="little"), "u1"),
    }


def save_clothes(name, dressing, parts, hidden):
    clothes = {"boneNames": dressing.figure.names, "hidden": hidden, "parts": parts}
    path = RIG / f"{name}_wear.json"
    path.write_text(json.dumps(clothes, separators=(",", ":")))
    log(f"saved {path.name}, {path.stat().st_size // 1024} KB")
